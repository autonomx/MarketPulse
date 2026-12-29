"""Music's feature declaration: the library, the takes and their jobs."""
from __future__ import annotations

from fastapi import APIRouter

from app.capabilities.registry import TOOL_DECLARATIONS
from app.jobs.handlers import JobHandlerSpec
from app.jobs.models import ResourceClass
from app.runtime.features import FeatureContext, FeatureModule
from app.runtime.ports import ContributionSpec

from .draft import DRAFT_JOB, DraftTask, draft_song
from .exports import EXPORT_JOB, ExportTask, run_export
from .heard import WORDS_JOB, WordsTask
from .jobs import import_take, make_take
from .layer_jobs import split_song
from .routes import router
from .singer_jobs import change_singer
from .style_jobs import learn_style
from .style_routes import router as style_router
from .styles import STYLE_JOB, StyleTask
from .takes import ANALYZE_JOB, GENERATE_JOB, IMPORT_JOB, SEPARATE_JOB, SING_JOB, TakeInput
from .words_jobs import read_words

# Longer than the longest song takes to make; the music service ends a run that hangs.
_ENGINE_SECONDS = 5_400
# 40 songs of 4 minutes take under an hour on the owner's card; the music service ends a run that hangs.
_LEARNING_SECONDS = 21_600
# A large project is tens of gigabytes to pack, or to unpack and check.
_BACKUP_SECONDS = 10_800


def _router(_context: FeatureContext) -> APIRouter:
    return router


def _style_router(_context: FeatureContext) -> APIRouter:
    return style_router


def _song_tool(_context: FeatureContext):
    from .assistant_tool import MusicTool

    return MusicTool()


FEATURE = FeatureModule(
    id="music",
    title="Music Studio",
    tier="platform",
    # Its tool for making a song is contributed only when assistant tools can run it.
    uses=("voice", "assistant-tools"),
    contributions=(ContributionSpec(TOOL_DECLARATIONS, _song_tool),),
    routers=(_router, _style_router),
    job_handlers=(
        JobHandlerSpec(type=GENERATE_JOB, run=make_take, failure_code="music_take_failed", input_model=TakeInput,
                       resource_class=ResourceClass.GPU_MUSIC, timeout_seconds=_ENGINE_SECONDS),
        JobHandlerSpec(type=ANALYZE_JOB, run=make_take, failure_code="music_reading_failed", input_model=TakeInput,
                       resource_class=ResourceClass.GPU_MUSIC, timeout_seconds=_ENGINE_SECONDS),
        JobHandlerSpec(type=STYLE_JOB, run=learn_style, failure_code="music_style_failed", input_model=StyleTask,
                       resource_class=ResourceClass.GPU_MUSIC, timeout_seconds=_LEARNING_SECONDS),
        JobHandlerSpec(type=IMPORT_JOB, run=import_take, failure_code="music_import_failed", input_model=TakeInput,
                       resource_class=ResourceClass.CPU, timeout_seconds=900),
        JobHandlerSpec(type=SEPARATE_JOB, run=split_song, failure_code="music_split_failed", input_model=TakeInput,
                       resource_class=ResourceClass.GPU_AUDIO, timeout_seconds=_ENGINE_SECONDS),
        JobHandlerSpec(type=SING_JOB, run=change_singer, failure_code="music_singer_failed", input_model=TakeInput,
                       resource_class=ResourceClass.GPU_AUDIO, timeout_seconds=_ENGINE_SECONDS),
        JobHandlerSpec(type=WORDS_JOB, run=read_words, failure_code="music_words_failed", input_model=WordsTask,
                       resource_class=ResourceClass.GPU_AUDIO, timeout_seconds=_ENGINE_SECONDS),
        JobHandlerSpec(type=DRAFT_JOB, run=draft_song, failure_code="music_draft_failed", input_model=DraftTask,
                       resource_class=ResourceClass.GPU_LLM, timeout_seconds=900),
        JobHandlerSpec(type=EXPORT_JOB, run=run_export, failure_code="music_export_failed", input_model=ExportTask,
                       resource_class=ResourceClass.CPU, timeout_seconds=_BACKUP_SECONDS),
    ),
)
