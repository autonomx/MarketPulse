"""The operator's commands for the accounts of a hosted server (cloud profile, CH-9, CH-10).

    python -m app.composition.operator_cli invite [--note TEXT] [--site https://omnix.example]
    python -m app.composition.operator_cli grant-operator EMAIL
    python -m app.composition.operator_cli revoke-operator EMAIL
    python -m app.composition.operator_cli reset-password EMAIL [--site https://omnix.example]
    python -m app.composition.operator_cli delete-account EMAIL --confirm EMAIL
    python -m app.composition.operator_cli reseal-keys

An invite is how anyone joins an invite-only server, the operator's own first
account included. The operator role holds the installation's permissions on the
cloud (providers, features, the server's own settings); nobody has it until
granted here. A reset link is the only way back into an account whose password
is lost: the server sends no email. Deleting an account removes its workspace's
rows, blobs, voices and key; it cannot be undone. After a change of
OMNIX_SECRET_KEY, reseal-keys seals every stored key with the new one; the old
key can then leave OMNIX_SECRET_KEYS_PREVIOUS.
"""

from __future__ import annotations

import argparse
import json
import shutil
from collections.abc import Sequence
from typing import Any, NoReturn

from app.persistence.account_deletion import AccountDeletionRefused, delete_account
from app.persistence.database import default_database
from app.persistence.tenant_scope import system_scope
from app.persistence.unit_of_work import unit_of_work
from app.security.auth.service import AccountError, AuthService, normalize_email
from app.security.auth.settings import resolve_auth_settings
from app.security.permissions import OPERATOR_ROLE


class OperatorError(RuntimeError):
    pass


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> NoReturn:
        raise OperatorError(message)


def build_parser() -> argparse.ArgumentParser:
    parser = _Parser(prog="python -m app.composition.operator_cli", description=__doc__.split("\n\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)
    invite = commands.add_parser("invite", help="Print a one-time sign-up link (valid a week)")
    invite.add_argument("--note", default="", help="Who it is for, kept with the invite")
    invite.add_argument("--site", default="", help="The server's address, e.g. https://omnix.example")
    for name in ("grant-operator", "revoke-operator"):
        commands.add_parser(name).add_argument("email")
    reset = commands.add_parser("reset-password", help="Print a one-time link that sets a new password")
    reset.add_argument("email")
    reset.add_argument("--site", default="", help="The server's address, e.g. https://omnix.example")
    delete = commands.add_parser("delete-account", help="Delete an account and everything of its own")
    delete.add_argument("email")
    delete.add_argument("--confirm", required=True, help="The account's email again")
    commands.add_parser("reseal-keys", help="Seal every stored key with the current OMNIX_SECRET_KEY")
    return parser


def _user(work: Any, email: str) -> str:
    user_id = work.identities.user_by_email(normalize_email(email))
    if not user_id:
        raise OperatorError("account_not_found")
    return str(user_id)


def set_operator(email: str, *, granted: bool, database: Any = None) -> dict[str, Any]:
    with system_scope("operator.cli"), unit_of_work(database or default_database()) as work:
        user_id = _user(work, email)
        workspace_id = work.identities.primary_workspace(user_id)
        if not workspace_id:
            raise OperatorError("account_has_no_workspace")
        roles = set(work.identities.load_context(user_id=user_id, workspace_id=workspace_id).roles)
        roles = roles | {OPERATOR_ROLE} if granted else roles - {OPERATOR_ROLE}
        work.identities.set_membership_roles(user_id=user_id, workspace_id=workspace_id, roles=tuple(sorted(roles)))
        work.commit()
    return {"ok": True, "user_id": user_id, "workspace_id": workspace_id, "roles": sorted(roles)}


def invite_link(*, note: str = "", site: str = "", service: AuthService | None = None) -> dict[str, Any]:
    service = service or AuthService(resolve_auth_settings())
    try:
        issued = service.issue_operator_invite(note=note)
    except AccountError as exc:
        raise OperatorError(exc.code) from exc
    return {"ok": True, "link": f"{site.rstrip('/')}/login?invite={issued.token}", "expires_at": issued.expires_at}


def reset_link(email: str, *, site: str = "", service: AuthService | None = None) -> dict[str, Any]:
    service = service or AuthService(resolve_auth_settings())
    try:
        issued = service.issue_password_reset(email)
    except AccountError as exc:
        raise OperatorError(exc.code) from exc
    return {"ok": True, "link": f"{site.rstrip('/')}/login?reset={issued.token}", "expires_at": issued.expires_at}


def remove_account(email: str, *, confirm: str, database: Any = None, blob_store: Any = None) -> dict[str, Any]:
    if normalize_email(confirm) != normalize_email(email):
        raise OperatorError("confirmation_does_not_match")
    with system_scope("operator.cli"), unit_of_work(database or default_database()) as work:
        user_id = _user(work, email)
        try:
            deletion = delete_account(work.connection, user_id=user_id)
        except AccountDeletionRefused as exc:
            work.rollback()
            raise OperatorError(exc.code) from exc
        work.commit()
    # Files after the commit: a failed deletion leaves every file of a still-present account.
    from app.persistence.blob_store import default_blob_store
    from app.platform.voice.jobs import workspace_voice_folders

    store = blob_store or default_blob_store()
    blobs = sum(1 for key in deletion.blob_keys if store.delete(key))
    cached = _forget_cached_copies(deletion.blob_checksums)
    folders = 0
    for workspace_id in deletion.workspaces:
        for folder in workspace_voice_folders(workspace_id):
            if folder.is_dir():
                shutil.rmtree(folder)
                folders += 1
    return {
        "ok": True,
        "user_id": deletion.user_id,
        "deleted_workspaces": list(deletion.workspaces),
        "left_workspaces": list(deletion.left_workspaces),
        "rows": deletion.rows,
        "blobs": blobs,
        "voice_folders": folders,
        "cached_copies": cached,
    }


def _forget_cached_copies(checksums: Sequence[str]) -> int:
    """A remote blob store's local copies (``assets.content``) are cached by checksum: the deleted blobs' go too.
    A copy another account shares is only a cache: it is fetched again when next read."""
    import re

    from app.runtime.paths import resources_data_root

    root = resources_data_root() / "cache" / "blobs"
    removed = 0
    for checksum in checksums:
        if not re.fullmatch(r"[0-9a-f]{64}", checksum):
            continue
        for path in (root / checksum[:2]).glob(f"{checksum}*"):
            if path.is_file():
                path.unlink()
                removed += 1
    return removed


def reseal_keys(*, database: Any = None, keyring: Any = None) -> dict[str, Any]:
    from app.config.env import environment
    from app.security.workspace_secrets import SecretKeyring, WorkspaceSecretStore

    store = WorkspaceSecretStore(database or default_database(), keyring or SecretKeyring.from_environment(environment()))
    with system_scope("operator.cli"):
        counts = store.reseal()
    return {"ok": counts["unreadable"] == 0, **counts}


def run(argv: Sequence[str] | None = None) -> dict[str, Any]:
    args = build_parser().parse_args(list(argv) if argv is not None else None)
    if args.command == "invite":
        return invite_link(note=args.note, site=args.site)
    if args.command in {"grant-operator", "revoke-operator"}:
        return set_operator(args.email, granted=args.command == "grant-operator")
    if args.command == "reseal-keys":
        return reseal_keys()
    if args.command == "reset-password":
        return reset_link(args.email, site=args.site)
    return remove_account(args.email, confirm=args.confirm)


def main(argv: Sequence[str] | None = None) -> int:
    try:
        result = run(argv)
    except OperatorError as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))
        return 2
    print(json.dumps(result, indent=2, sort_keys=True, default=str))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
