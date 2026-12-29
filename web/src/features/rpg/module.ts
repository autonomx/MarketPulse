import { defineModule } from '../../app/moduleManifest';

/** The workspace module this feature provides (WP-9.7). */
export const rpgModule = defineModule({
  id: 'rpg',
  label: 'RPG',
  summary: 'Deterministic AI role-playing engine, turn contracts, journal, party, combat, and reports.',
  route: '/rpg',
  icon: '✦',
  backendModules: ['hermes', 'rpg'],
  apiPrefixes: [
    '/api/rpg', '/api/assets', '/api/jobs', '/api/reports', '/api/replay', '/api/hermes', '/api/agent',
    '/api/prompts',
    // Its paintings: whether the painter is there, loading and freeing it, and the drawing it follows.
    '/api/image-generation/model/status', '/api/image-generation/model/ensure-loaded',
    '/api/image-generation/model/unload', '/api/image-generation/references',
    // A song in the way of the voices: whether it is still being made, and stopping it.
    '/api/tts/song',
  ],
  usesOperations: [
    'GET /api/image-generation/model/status', 'POST /api/image-generation/model/ensure-loaded',
    'POST /api/image-generation/model/unload',
  ],
  modeLabel: 'RPG',
  loadWorkspace: () => import('./opening/RpgOpening').then((module) => module.RpgOpening),
  activateRuntime: async (_context, store) => {
    store.add((await import('./rpgTurnUiStore')).installRpgTurnUiFetchInterceptor());
  },
});
