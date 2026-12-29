"""What a shared server (``OMNIX_PROFILE=cloud``) does not offer (cloud hosting plan 5.4).

Plain lists, below every package that enforces them: ``settings.cloud`` (choices a workspace may save),
``providers`` (what is built), ``runtime.feature_catalog`` (what starts) and the assistant's tools.
"""
from __future__ import annotations

# The chat providers a stranger may use: hosted APIs, each called with the workspace's own key.
CLOUD_CHAT_PROVIDERS = frozenset({"openrouter", "cerebras"})
# Providers that run programs on the server or call addresses on its network.
CLOSED_CHAT_PROVIDERS = frozenset({"claude_cli", "chatgpt_codex", "lmstudio", "llamacpp", "openai_compatible"})
# CH-6: features a shared server does not run. Trading acts with the owner's broker and data credentials, the
# desktop companion with the server's screen, the agent runtime and Hermes run programs on it; audiobook and dubbing
# come back once hosted speech covers them; music makes its songs on the owner's own GPU. ``OMNIX_FEATURES_DISABLED``
# must name each; the server will not start otherwise (``runtime.feature_catalog``).
CLOSED_FEATURES = frozenset({"trading", "desktop-companion", "agent-runtime", "hermes", "audiobook", "dubbing",
                             "music"})
# The assistant's built-in connectors act as the server, not the workspace: its browser, its MCP programs, the GitHub
# CLI's sign-in, devices on its network, one Google OAuth client. None is offered on a shared server; tools an
# enabled feature declares for its own data stay.
CLOSED_ASSISTANT_TOOLS = frozenset({"browser", "calendar", "contacts", "github", "gmail", "home", "kasa", "mcp"})
# Job resource classes a shared server has no worker for: their engines are local models (Voice Studio's
# separation, enhancement and watermark tools; image generation). A job of one is refused when it is submitted,
# rather than waiting for ever (docker-compose.cloud.yml runs the cpu, llm, tts, stt and research pools).
CLOSED_JOB_RESOURCES = frozenset({"gpu:audio", "gpu:image", "gpu:music"})
# Job types a shared server never runs, whatever their class: installing, removing or checking local model packs
# (the routes are closed there; the generic jobs route must not reopen them, the operator's role included).
CLOSED_JOB_TYPES = frozenset({"models.install", "models.remove", "models.verify"})
