"""Deleting an account and everything of its own (cloud profile, CH-10).

An account on the cloud owns one workspace, and every row of an app carries its
workspace's id. Deleting the account removes the rows of each workspace it is
the only member of, whatever table holds them (most cascade from the workspace,
some do not), then the workspace and the user. A workspace someone else also
belongs to keeps its rows: the account only leaves it.

The blobs of the deleted rows are not rows: the caller removes them, by the keys
returned, after the transaction commits. Backup archives taken earlier still
hold the account until they age out of their retention.

Runs inside one transaction under the ``operator.cli`` system scope.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from psycopg import errors, sql

from app.runtime.tenant_context import LOCAL_WORKSPACE_ID

# Columns that name a blob of the row's workspace.
_BLOB_KEY_COLUMNS = ("storage_key", "artifact_storage_key")
# A table that lists backup copies, not the workspace's own blobs: its rows go, its keys stay with the backup.
_NOT_OWN_BLOBS = frozenset({"omnix_backup_blob_manifest"})


class AccountDeletionRefused(RuntimeError):
    """The account cannot be deleted as it stands; ``code`` says why."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class AccountDeletion:
    user_id: str
    workspaces: tuple[str, ...]
    left_workspaces: tuple[str, ...]
    rows: int
    blob_keys: tuple[str, ...]
    # The blobs' checksums: a remote blob store's local copies are cached by checksum.
    blob_checksums: tuple[str, ...] = ()


def delete_account(connection: Any, *, user_id: str) -> AccountDeletion:
    if connection.execute("SELECT 1 FROM omnix_users WHERE id = %s", (user_id,)).fetchone() is None:
        raise AccountDeletionRefused("account_not_found")
    owned: list[str] = []
    shared: list[str] = []
    for (workspace_id,) in connection.execute(
        "SELECT workspace_id FROM omnix_workspace_memberships WHERE user_id = %s ORDER BY workspace_id", (user_id,)
    ).fetchall():
        if workspace_id == LOCAL_WORKSPACE_ID:
            raise AccountDeletionRefused("installation_account")
        others = connection.execute(
            "SELECT count(*) FROM omnix_workspace_memberships WHERE workspace_id = %s AND user_id <> %s",
            (workspace_id, user_id),
        ).fetchone()[0]
        (shared if others else owned).append(str(workspace_id))
    created_shared = connection.execute(
        "SELECT id FROM omnix_workspaces WHERE created_by = %s AND NOT (id = ANY(%s)) LIMIT 1", (user_id, owned)
    ).fetchone()
    if created_shared is not None:
        raise AccountDeletionRefused("workspace_shared_with_others")

    # The workspace's audit trail is its own data and goes with it, as retention removes old events (WP-5.2).
    connection.execute("SELECT set_config('omnix.audit_maintenance', 'on', true)")
    tables = _workspace_tables(connection)
    blob_keys: list[str] = []
    checksums: list[str] = []
    rows = 0
    for workspace_id in owned:
        keys, sums = _blob_keys(connection, tables, workspace_id)
        blob_keys.extend(keys)
        checksums.extend(sums)
        rows += _delete_workspace_rows(connection, tables, workspace_id)
        rows += connection.execute("DELETE FROM omnix_workspaces WHERE id = %s", (workspace_id,)).rowcount
    connection.execute(
        "DELETE FROM omnix_workspace_memberships WHERE user_id = %s AND workspace_id = ANY(%s)", (user_id, shared)
    )
    try:
        with connection.transaction():
            connection.execute("DELETE FROM omnix_users WHERE id = %s", (user_id,))
    except errors.ForeignKeyViolation as exc:
        raise AccountDeletionRefused("account_still_referenced") from exc
    return AccountDeletion(
        user_id=user_id,
        workspaces=tuple(owned),
        left_workspaces=tuple(shared),
        rows=rows,
        blob_keys=tuple(sorted(set(blob_keys))),
        blob_checksums=tuple(sorted(set(checksums))),
    )


def _workspace_tables(connection: Any) -> dict[str, frozenset[str]]:
    """Every table with a ``workspace_id`` column, with its columns."""
    found: dict[str, set[str]] = {}
    for table, column in connection.execute(
        """SELECT c.table_name, c.column_name
             FROM information_schema.columns AS c
             JOIN information_schema.tables AS t
               ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
            WHERE c.table_schema = current_schema()
              AND c.table_name IN (SELECT table_name FROM information_schema.columns
                                    WHERE table_schema = current_schema() AND column_name = 'workspace_id')
            ORDER BY c.table_name, c.column_name"""
    ).fetchall():
        found.setdefault(str(table), set()).add(str(column))
    found.pop("omnix_workspaces", None)
    return {table: frozenset(columns) for table, columns in sorted(found.items())}


def _blob_keys(connection: Any, tables: dict[str, frozenset[str]], workspace_id: str) -> tuple[list[str], list[str]]:
    keys: list[str] = []
    checksums: list[str] = []
    for table, columns in tables.items():
        if table in _NOT_OWN_BLOBS:
            continue
        for column in _BLOB_KEY_COLUMNS:
            if column in columns:
                query = sql.SQL("SELECT {} FROM {} WHERE workspace_id = %s AND {} IS NOT NULL").format(
                    sql.Identifier(column), sql.Identifier(table), sql.Identifier(column)
                )
                keys.extend(str(row[0]) for row in connection.execute(query, (workspace_id,)).fetchall() if row[0])
        if "storage_key" in columns and "checksum_sha256" in columns:
            query = sql.SQL("SELECT checksum_sha256 FROM {} WHERE workspace_id = %s AND checksum_sha256 IS NOT NULL"
                            ).format(sql.Identifier(table))
            checksums.extend(str(row[0]) for row in connection.execute(query, (workspace_id,)).fetchall() if row[0])
    return keys, checksums


def _delete_workspace_rows(connection: Any, tables: dict[str, frozenset[str]], workspace_id: str) -> int:
    """Delete the workspace's rows from every table, retrying a table another one still points at after that
    one's rows are gone; refused when a pass removes nothing more."""
    pending = list(tables)
    deleted = 0
    while pending:
        blocked: list[str] = []
        for table in pending:
            query = sql.SQL("DELETE FROM {} WHERE workspace_id = %s").format(sql.Identifier(table))
            try:
                with connection.transaction():
                    deleted += connection.execute(query, (workspace_id,)).rowcount
            except errors.ForeignKeyViolation:
                blocked.append(table)
        if len(blocked) == len(pending):
            raise AccountDeletionRefused("workspace_rows_still_referenced:" + ",".join(blocked))
        pending = blocked
    return deleted


__all__ = ["AccountDeletion", "AccountDeletionRefused", "delete_account"]
