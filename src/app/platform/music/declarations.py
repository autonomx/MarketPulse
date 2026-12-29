"""What the kernel reads about Music without loading it (ADR-0016): kernel imports only."""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.persistence.declarations import (
    FeaturePermissions,
    PermissionDeclaration,
    RetentionDeclaration,
    SettingsSection,
)


class MusicSettingsProfile(BaseModel):
    """Music's section of the settings profile: what a new song starts with, and when to warn about space."""

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    language: str = Field(default="en", max_length=8)
    # The chat provider that drafts lyrics; empty is the workspace's own model.
    writer: str = Field(default="", max_length=64)
    export_format: str = Field(default="flac", max_length=8)
    export_loudness: str = Field(default="none", max_length=16)
    warn_at_gigabytes: int = Field(default=50, ge=1, le=100_000)


def _expire_unkept_takes(connection: Any, retention_days: int, batch_size: int) -> int:
    from .repository import expire_unkept_takes

    return expire_unkept_takes(connection, retention_days, batch_size)


def _delete_old_exports(connection: Any, retention_days: int, batch_size: int) -> int:
    from .repository import delete_old_exports

    return delete_old_exports(connection, retention_days, batch_size)


def _remove_discarded(connection: Any, retention_days: int, batch_size: int) -> int:
    from .files import remove_discarded

    return remove_discarded(connection, retention_days, batch_size)


SETTINGS = (SettingsSection("music", MusicSettingsProfile, order=90),)
# Takes nobody kept go after 30 days; a version's audio is never removed on its own (plan, section 8).
RETENTION = (
    RetentionDeclaration("music_unkept_takes", delete=_expire_unkept_takes),
    RetentionDeclaration("music_exports", delete=_delete_old_exports),
    RetentionDeclaration("music_discarded_audio", delete=_remove_discarded),
)
PERMISSIONS = (
    FeaturePermissions(
        "music",
        read=PermissionDeclaration("music:read", "Music (read)", member=True),
        write=PermissionDeclaration("music:write", "Music (write)", member=True),
    ),
)
