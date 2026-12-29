"""Where Music's audio is kept: the asset store, and the notes of audio that nothing refers to.

A file is written down as discarded before it is stored, and the note goes when a row refers to the file. A crash in
between leaves a note, not an orphan; the retention worker removes what is noted for longer than a day.
"""
from __future__ import annotations

import logging
import shutil
import tempfile
import uuid
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.persistence.tenant import TenantContext, tenant_context
from app.persistence.unit_of_work import unit_of_work

from . import repository as store

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class StoredFile:
    asset_id: str
    byte_size: int


def music_folder(*parts: str) -> Path:
    from app.runtime.paths import resources_data_root

    return resources_data_root().joinpath("music", *parts)


@contextmanager
def work_folder() -> Iterator[Path]:
    """An empty folder for one job's files, removed afterwards."""
    root = music_folder("work")
    root.mkdir(parents=True, exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix="job-", dir=root))
    try:
        yield folder
    finally:
        shutil.rmtree(folder, ignore_errors=True)


def store_file(
    database: Any, context: TenantContext, path: Path, *, title: str, mime_type: str = "audio/flac", job_id: str = "",
    parents: Iterable[str] = (), picture: bool = False,
) -> StoredFile:
    """Keep a file as an asset, of sound or a ``picture``. The caller's row, with ``keep_audio``, makes it stay."""
    from app.assets import AssetRecord, AssetType, default_asset_store

    asset_id = f"music:{uuid.uuid4().hex}"
    with unit_of_work(database) as work:
        store.PostgresMusicRepository(work.connection).discard(context, [asset_id])
        work.commit()
    size = path.stat().st_size
    default_asset_store().upsert_asset(AssetRecord(
        id=asset_id, module="music", type=AssetType.IMAGE if picture else AssetType.MUSIC, mime_type=mime_type, storage_path=str(path),
        metadata={"title": title}, source_job_id=job_id or None, parent_asset_ids=[each for each in parents if each],
        created_at=datetime.now(timezone.utc).isoformat(), compat={"contract": "music_v1"},
    ))
    return StoredFile(asset_id, size)


def local_file(asset_id: str | None) -> Path:
    """The asset's file on this machine; ``FileNotFoundError`` when it is gone."""
    from app.assets import default_asset_store
    from app.assets.content import materialize_asset

    asset = default_asset_store().get_asset(asset_id) if asset_id else None
    if asset is None:
        raise FileNotFoundError(asset_id or "no audio")
    return materialize_asset(asset)


def remove(database: Any, context: TenantContext, asset_ids: Iterable[str]) -> None:
    """Delete audio already noted as discarded. What fails stays noted, for the retention worker."""
    from app.assets import default_asset_store

    for asset_id in asset_ids:
        try:
            default_asset_store().delete_asset(asset_id)
            with unit_of_work(database) as work:
                store.PostgresMusicRepository(work.connection).keep_audio(context, asset_id)
                work.commit()
        except Exception:
            logger.warning("Music couldn't remove audio %s; it is tried again later", asset_id, exc_info=True)


def remove_discarded(connection: Any, retention_days: int, batch_size: int) -> int:
    """The retention worker's turn, across workspaces: mark each asset deleted and remove its file."""
    from app.persistence.asset_repository import PostgresAssetRepository
    from app.persistence.blob_store import default_blob_store

    gone = store.discarded_audio(connection, retention_days, batch_size)
    assets = PostgresAssetRepository(connection)
    for workspace_id, asset_id in gone:
        context = tenant_context(user_id="system:retention", workspace_id=workspace_id, membership_id="system:retention",
                                 roles=("system",))
        asset = assets.get_asset(context, asset_id)
        if asset is not None:
            if asset["lifecycle_status"] != "deleted":
                assets.mark_deleted(context, asset_id=asset_id, expected_revision=asset["revision"])
            default_blob_store().delete(asset["storage_key"])
        store.forget_discard(connection, asset_id)
    return len(gone)


__all__ = ["StoredFile", "local_file", "music_folder", "remove", "remove_discarded", "store_file", "work_folder"]
