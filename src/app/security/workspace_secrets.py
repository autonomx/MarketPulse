"""Each workspace's own credentials on a shared server (cloud hosting plan, step 1).

On the ``cloud`` profile there is no server key: every account pays for its own
models with its own key, and no account can reach another's, the owner's
included (CH-1, docs/roadmap/CLOUD_HOSTING_PLAN_2026-12-17.md). The keys live in
``omnix_workspace_secrets`` under row-level security, sealed with AES-GCM by the
server's ``OMNIX_SECRET_KEY``, which never enters the database. A local
installation keeps its keys in the OS-protected store
(``provider_secret_store``) and never reaches this module.

A sealed value is bound to its workspace and name (the AEAD's associated data),
so a row copied into another workspace does not open. ``key_id`` names the key
that sealed a row; keys retired by a rotation stay readable through
``OMNIX_SECRET_KEYS_PREVIOUS`` until their rows are sealed again.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import logging
import os
import re
import threading
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.config.env import env_str
from app.runtime.tenant_context import TenantAccessDenied, TenantContext

logger = logging.getLogger(__name__)

SECRET_NAME = re.compile(r"^[a-z][a-z0-9_]*:[a-z0-9_]+$")
KEY_BYTES = 32
NONCE_BYTES = 12
# The roles that may set or remove a workspace's keys; every member uses them (CH-2).
KEY_ADMIN_ROLES = ("owner", "admin")
_AAD_PREFIX = b"omnix-workspace-secret\0"
_KEY_ID_PREFIX = b"omnix-secret-key-id\0"


class SecretKeyUnavailable(RuntimeError):
    """The server has no usable ``OMNIX_SECRET_KEY``."""


def provider_secret_name(provider: str) -> str:
    return f"provider:{provider}"


def research_secret_name(provider: str) -> str:
    return f"research:{provider}"


def _decoded_key(value: str, variable: str) -> bytes:
    text = value.strip()
    try:
        key = base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))
    except (binascii.Error, ValueError) as error:
        raise SecretKeyUnavailable(f"{variable} must be base64 of {KEY_BYTES} random bytes") from error
    if len(key) != KEY_BYTES:
        raise SecretKeyUnavailable(f"{variable} must be base64 of {KEY_BYTES} random bytes")
    return key


def key_id(key: bytes) -> str:
    """A stable, non-secret name for a key, stored beside what it sealed."""
    return hashlib.sha256(_KEY_ID_PREFIX + key).hexdigest()[:16]


def new_secret_key() -> str:
    """A fresh value for ``OMNIX_SECRET_KEY``."""
    return base64.urlsafe_b64encode(os.urandom(KEY_BYTES)).decode("ascii").rstrip("=")


def _associated_data(workspace_id: str, name: str) -> bytes:
    return _AAD_PREFIX + workspace_id.encode("utf-8") + b"\0" + name.encode("utf-8")


@dataclass(frozen=True, slots=True)
class SealedSecret:
    key_id: str
    nonce: bytes
    ciphertext: bytes


@dataclass(frozen=True, slots=True)
class SecretKeyring:
    """The key that seals new values, and the retired ones that still open old rows."""

    current: bytes
    previous: tuple[bytes, ...] = ()

    @classmethod
    def from_environment(cls, env: Mapping[str, str] | None = None) -> SecretKeyring:
        current = (env_str("OMNIX_SECRET_KEY", "", env=env) or "").strip()
        if not current:
            raise SecretKeyUnavailable(
                "OMNIX_SECRET_KEY is required on the cloud profile: it seals each workspace's own keys"
            )
        previous = (env_str("OMNIX_SECRET_KEYS_PREVIOUS", "", env=env) or "").split(",")
        return cls(
            _decoded_key(current, "OMNIX_SECRET_KEY"),
            tuple(_decoded_key(value, "OMNIX_SECRET_KEYS_PREVIOUS") for value in previous if value.strip()),
        )

    def seal(self, value: str, *, workspace_id: str, name: str) -> SealedSecret:
        nonce = os.urandom(NONCE_BYTES)
        ciphertext = AESGCM(self.current).encrypt(nonce, value.encode("utf-8"), _associated_data(workspace_id, name))
        return SealedSecret(key_id(self.current), nonce, ciphertext)

    def open(self, sealed: SealedSecret, *, workspace_id: str, name: str) -> str:
        """The value, or ``InvalidTag`` when no key here sealed it for this workspace and name."""
        for key in (self.current, *self.previous):
            if key_id(key) == sealed.key_id:
                plain = AESGCM(key).decrypt(sealed.nonce, sealed.ciphertext, _associated_data(workspace_id, name))
                return plain.decode("utf-8")
        raise InvalidTag()


def _checked_names(names: Iterable[str]) -> tuple[str, ...]:
    checked = tuple(dict.fromkeys(str(name) for name in names))
    for name in checked:
        if not SECRET_NAME.match(name):
            raise ValueError(f"invalid secret name {name!r}")
    return checked


class WorkspaceSecretStore:
    """Reads and writes one workspace's sealed credentials.

    Every call names its workspace through ``context``, and the connection is
    scoped to the same workspace by row-level security, so a mistake in one
    filter still reads nothing of another account's.
    """

    def __init__(self, database: Any, keyring: SecretKeyring) -> None:
        self.database = database
        self.keyring = keyring

    def read(self, context: TenantContext, names: Iterable[str]) -> dict[str, str]:
        """The values of ``names`` this workspace has set; a name not set, or not readable, is left out."""
        wanted = _checked_names(names)
        if not wanted:
            return {}
        with self.database.connection() as connection:
            rows = connection.execute(
                """
                SELECT name, key_id, nonce, ciphertext
                  FROM omnix_workspace_secrets
                 WHERE workspace_id = %s AND name = ANY(%s)
                """,
                (context.workspace_id, list(wanted)),
            ).fetchall()
        values: dict[str, str] = {}
        for name, sealed_key_id, nonce, ciphertext in rows:
            sealed = SealedSecret(str(sealed_key_id), bytes(nonce), bytes(ciphertext))
            try:
                values[str(name)] = self.keyring.open(sealed, workspace_id=context.workspace_id, name=str(name))
            except InvalidTag:
                # A key retired without OMNIX_SECRET_KEYS_PREVIOUS, or a row that is not this workspace's.
                logger.error(
                    "workspace secret %s of %s does not open with the server's keys; it reads as not set",
                    name,
                    context.workspace_id,
                )
        return values

    def write(self, context: TenantContext, changes: Mapping[str, str]) -> None:
        """Set each name to its value; an empty value removes it."""
        if not changes:
            return
        if not context.has_role(*KEY_ADMIN_ROLES):
            raise TenantAccessDenied("only the workspace's owner or an admin can change its keys")
        names = _checked_names(changes)
        with self.database.transaction() as connection:
            for name in names:
                value = str(changes[name] or "").strip()
                if not value:
                    connection.execute(
                        "DELETE FROM omnix_workspace_secrets WHERE workspace_id = %s AND name = %s",
                        (context.workspace_id, name),
                    )
                    continue
                sealed = self.keyring.seal(value, workspace_id=context.workspace_id, name=name)
                connection.execute(
                    """
                    INSERT INTO omnix_workspace_secrets
                        (workspace_id, name, key_id, nonce, ciphertext, updated_by)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    ON CONFLICT (workspace_id, name) DO UPDATE
                       SET key_id = EXCLUDED.key_id,
                           nonce = EXCLUDED.nonce,
                           ciphertext = EXCLUDED.ciphertext,
                           updated_by = EXCLUDED.updated_by,
                           updated_at = CURRENT_TIMESTAMP
                    """,
                    (context.workspace_id, name, sealed.key_id, sealed.nonce, sealed.ciphertext, context.owner_user_id),
                )
        from app.security import audit

        for name in names:
            removed = not str(changes[name] or "").strip()
            audit.record(
                "secret.delete" if removed else "secret.set",
                target_type="workspace_secret",
                target_id=name,
                workspace_id=context.workspace_id,
                actor_user_id=context.owner_user_id,
            )


    def reseal(self) -> dict[str, int]:
        """Seal again with the current key every row a retired key sealed, so that key can be dropped from
        ``OMNIX_SECRET_KEYS_PREVIOUS`` (the operator's CLI; it reads every workspace, under ``operator.cli``).
        A row no listed key opens is left as it is, and counted."""
        current = key_id(self.keyring.current)
        resealed = unreadable = 0
        with self.database.transaction() as connection:
            rows = connection.execute(
                """SELECT workspace_id, name, key_id, nonce, ciphertext FROM omnix_workspace_secrets
                    WHERE key_id <> %s FOR UPDATE""",
                (current,),
            ).fetchall()
            for workspace_id, name, sealed_key_id, nonce, ciphertext in rows:
                try:
                    value = self.keyring.open(SealedSecret(str(sealed_key_id), bytes(nonce), bytes(ciphertext)),
                                              workspace_id=str(workspace_id), name=str(name))
                except InvalidTag:
                    unreadable += 1
                    continue
                sealed = self.keyring.seal(value, workspace_id=str(workspace_id), name=str(name))
                connection.execute(
                    """UPDATE omnix_workspace_secrets SET key_id = %s, nonce = %s, ciphertext = %s
                        WHERE workspace_id = %s AND name = %s""",
                    (sealed.key_id, sealed.nonce, sealed.ciphertext, workspace_id, name),
                )
                resealed += 1
        return {"resealed": resealed, "unreadable": unreadable}


_LOCK = threading.Lock()
_STORE: WorkspaceSecretStore | None = None


def install_workspace_secret_store(store: WorkspaceSecretStore | None) -> None:
    global _STORE
    with _LOCK:
        _STORE = store


def installed_workspace_secret_store() -> WorkspaceSecretStore | None:
    with _LOCK:
        return _STORE


__all__ = [
    "KEY_ADMIN_ROLES",
    "SealedSecret",
    "SecretKeyUnavailable",
    "SecretKeyring",
    "WorkspaceSecretStore",
    "install_workspace_secret_store",
    "installed_workspace_secret_store",
    "key_id",
    "new_secret_key",
    "provider_secret_name",
    "research_secret_name",
]
