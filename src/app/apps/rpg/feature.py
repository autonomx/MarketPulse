"""RPG feature declaration."""
from __future__ import annotations

from app.jobs.handlers import JobHandlerSpec
from app.jobs.models import CreateJobRequest, ResourceClass
from app.settings.effective_defaults import apply_job_defaults
from app.runtime.background import BackgroundWorker
from app.runtime.capabilities import RuntimeCapability
from app.providers.facade import PROVIDER_CATALOGS
from app.runtime.features import FeatureModule
from app.runtime.ports import ContributionSpec

from app.apps.rpg.session.persistence.feature_repositories import RPG_REPOSITORY_SPECS
from app.apps.rpg.edge.api.compat_router import create_rpg_compatibility_router
from app.apps.rpg.edge.api.feature_routes import create_rpg_routes_router
from app.apps.rpg.edge.api.feature_routes.rpg_campaign_lore_routes import _kick_genesis_recovery
from app.apps.rpg.edge.api.turn_job import run_rpg_turn_job

from app.apps.rpg.session.jobs.turn_job_guard import rpg_turn_submission_policy
from app.apps.rpg.session.jobs.handlers import (
    RpgNarrationJobInput,
    RpgReportJobInput,
    RpgTurnJobInput,
)
from app.apps.rpg.session.jobs import (
    director_job,
    game_master_job,
    lives_names_job,
    narration_job,
    talk_lines_job,
    world_voices_job,
)
from app.apps.rpg.session.jobs.last10_report import run_rpg_last10_report_job
from app.apps.rpg.session.jobs.recorded import recorded
from app.apps.rpg.session.jobs.debug_observer import rpg_debug_job_observer
from app.apps.rpg.genesis.forge import scene_lore_job
from app.apps.rpg.genesis.forge.scene_lore_job import RpgSceneLoreJobInput
from app.apps.rpg.session.jobs.game_master_job import RpgGameMasterJobInput


def _rpg_submission_policy(request: CreateJobRequest) -> CreateJobRequest:
    routed = CreateJobRequest.model_validate(
        apply_job_defaults(request.model_dump(mode="python"))
    )
    return rpg_turn_submission_policy(routed)


def _compatibility_router(_context):
    return create_rpg_compatibility_router()


def _rpg_routes_router(context):
    return create_rpg_routes_router(context)


def _campaign_genesis_worker(context):
    async def recover() -> None:
        from app.apps.rpg.genesis.forge.async_coordinator import configure_campaign_genesis_owner

        owner = getattr(context.runtime_state, "background_runtime", None)
        if owner is not None:
            configure_campaign_genesis_owner(owner)
        _kick_genesis_recovery()

    async def stop() -> None:
        import asyncio

        from app.apps.rpg.genesis.forge.async_coordinator import stop_campaign_genesis_worker

        await asyncio.to_thread(stop_campaign_genesis_worker)

    return BackgroundWorker(
        name="rpg_campaign_genesis",
        monitor=object(),
        startup=(recover,),
        shutdown=(stop,),
        requires=frozenset({RuntimeCapability.RUN_JOB_WORKERS}),
    )

class _VisualProviderCatalog:
    family = "rpg_visual"

    def list_providers(self):
        from app.apps.rpg.narration.visual.providers.registry import list_visual_provider_options

        return list_visual_provider_options()


FEATURE = FeatureModule(
    id="rpg",
    title="RPG",
    tier="app",
    # The Hermes routes in app/apps/rpg/edge/hermes read assist mode through app.platform.chat.contracts.
    depends_on=("chat",),
    # World images use image providers, a campaign's voices the voice platform, a world's music the Music Studio; RPG runs
    # without any of them.
    uses=("image", "voice", "music"),
    routers=(_rpg_routes_router, _compatibility_router),
    repositories=RPG_REPOSITORY_SPECS,
    job_observers=(rpg_debug_job_observer,),
    background_workers=(_campaign_genesis_worker,),
    job_handlers=(
        JobHandlerSpec(
            type="rpg.turn",
            run=run_rpg_turn_job,
            failure_code="inline_job_failed",
            input_model=RpgTurnJobInput,
            resource_class=ResourceClass.GPU_LLM,
            timeout_seconds=900,
            submission_policy=_rpg_submission_policy,
        ),
        JobHandlerSpec(
            # Retired: nothing queues it; one left in the queue by an earlier release completes doing nothing.
            type="rpg.narration",
            run=recorded(narration_job.run_rpg_narration_job),
            failure_code="rpg_narration_failed",
            input_model=RpgNarrationJobInput,
            resource_class=ResourceClass.GPU_LLM,
            timeout_seconds=300,
            max_attempts=narration_job.MAX_ATTEMPTS,
        ),
        JobHandlerSpec(
            # Newcomers' full dossiers, written after the turn that met them.
            type="rpg.scene_lore",
            run=recorded(scene_lore_job.run_scene_lore_job),
            failure_code="rpg_scene_lore_failed",
            input_model=RpgSceneLoreJobInput,
            resource_class=ResourceClass.GPU_LLM,
            timeout_seconds=300,
            max_attempts=scene_lore_job.MAX_ATTEMPTS,
        ),
        JobHandlerSpec(
            # The game master's direction after a turn (EV-0): its proposals go to the proposal record.
            type="rpg.game_master",
            run=recorded(game_master_job.run_game_master_job),
            failure_code="rpg_game_master_failed",
            input_model=RpgGameMasterJobInput,
            resource_class=ResourceClass.GPU_LLM,
            timeout_seconds=180,
            max_attempts=game_master_job.MAX_ATTEMPTS,
        ),
        JobHandlerSpec(
            # A director's quest, written whole and checked (docs/rpg/design/director-quests.md).
            type=director_job.JOB_TYPE,
            run=recorded(director_job.run_director_job),
            failure_code="rpg_director_failed",
            input_model=director_job.RpgDirectorJobInput,
            resource_class=ResourceClass.GPU_LLM,
            timeout_seconds=director_job.TIMEOUT_SECONDS,
            max_attempts=director_job.MAX_ATTEMPTS,
        ),
        JobHandlerSpec(
            # A world's designed voices: described by the chat model (designed-voices.md) ...
            type=world_voices_job.DESCRIBE_JOB,
            run=recorded(world_voices_job.run_describe_job),
            failure_code="rpg_world_voices_describe_failed",
            input_model=world_voices_job.RpgWorldVoicesJobInput,
            resource_class=ResourceClass.GPU_LLM,
            timeout_seconds=world_voices_job.DESCRIBE_TIMEOUT_SECONDS,
            max_attempts=world_voices_job.MAX_ATTEMPTS,
        ),
        JobHandlerSpec(
            # ... then made by Voice Studio's design engine, the job waiting for it to be swapped in.
            type=world_voices_job.DESIGN_JOB,
            run=world_voices_job.run_design_job,
            failure_code="rpg_world_voices_design_failed",
            input_model=world_voices_job.RpgWorldVoicesJobInput,
            resource_class=ResourceClass.GPU_TTS,
            timeout_seconds=world_voices_job.DESIGN_TIMEOUT_SECONDS,
            max_attempts=world_voices_job.MAX_ATTEMPTS,
        ),
        JobHandlerSpec(
            # The lines of a conversation the hero overheard (ambient-talk.md, 8): two calls at most, no stale drop.
            type=talk_lines_job.JOB_TYPE,
            run=recorded(talk_lines_job.run_talk_lines_job),
            failure_code="rpg_talk_lines_failed",
            input_model=talk_lines_job.RpgTalkLinesJobInput,
            resource_class=ResourceClass.GPU_LLM,
            timeout_seconds=talk_lines_job.TIMEOUT_SECONDS,
            max_attempts=talk_lines_job.MAX_ATTEMPTS,
        ),
        JobHandlerSpec(
            # A world newborn's name (living-world.md, 4): two calls at most, then described for good.
            type=lives_names_job.JOB_TYPE,
            run=recorded(lives_names_job.run_lives_name_job),
            failure_code="rpg_lives_name_failed",
            input_model=lives_names_job.RpgLivesNameJobInput,
            resource_class=ResourceClass.GPU_LLM,
            timeout_seconds=lives_names_job.TIMEOUT_SECONDS,
            max_attempts=lives_names_job.MAX_ATTEMPTS,
        ),
        JobHandlerSpec(
            type="rpg.report.last10",
            run=run_rpg_last10_report_job,
            failure_code="rpg_last10_report_failed",
            input_model=RpgReportJobInput,
            resource_class=ResourceClass.CPU,
            timeout_seconds=120,
        ),
    ),
    contributions=(ContributionSpec(PROVIDER_CATALOGS, lambda _context: _VisualProviderCatalog()),),
)
