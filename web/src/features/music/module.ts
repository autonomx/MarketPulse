import { defineModule } from '../../app/moduleManifest';

export const musicModule = defineModule({
  id: 'music',
  label: 'Music Studio',
  summary: 'Create, edit and explore your music.',
  route: '/music',
  icon: '♪',
  modeLabel: 'Music Studio',
  backendModules: ['music'],
  apiPrefixes: ['/api/music'],
  loadWorkspace: () => import('./MusicWorkspace').then((module) => module.MusicWorkspace),
});
