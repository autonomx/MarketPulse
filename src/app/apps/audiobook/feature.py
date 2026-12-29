"""Audiobook FeatureModule declaration."""
from __future__ import annotations

from app.runtime.features import FeatureContext, FeatureModule

from .routes import create_audiobook_background_worker, create_audiobook_router


def _http_router(_context: FeatureContext):
    return create_audiobook_router()


def _background_worker(_context: FeatureContext):
    return create_audiobook_background_worker()


FEATURE = FeatureModule(
    id="audiobook",
    title="Audiobook",
    tier="app",
    # Voice output tuning comes through voice's contract; audiobook runs without voice enabled.
    # Songs under its chapters come from the music library; without Music a book has none.
    uses=("music", "voice"),
    routers=(_http_router,),
    background_workers=(_background_worker,),
)
