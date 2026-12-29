import { describe, expect, it } from 'vitest';
import { musicModule } from './module';

describe('Music module', () => {
  it('serves the music backend module under its own API prefix', () => {
    expect(musicModule.id).toBe('music');
    expect(musicModule.backendModules).toEqual(['music']);
    expect(musicModule.apiPrefixes).toEqual(['/api/music']);
  });
});
