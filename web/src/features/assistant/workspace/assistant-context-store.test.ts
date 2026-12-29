import { afterEach, describe, expect, it, vi } from 'vitest';

import { assistantContextStore, setDesktopShareAudioWanted, toggleDesktopShare } from './assistant-context-store';

describe('desktop share sound', () => {
  afterEach(() => {
    setDesktopShareAudioWanted(() => false);
    assistantContextStore.resetForTests();
    vi.unstubAllGlobals();
  });

  async function constraintsOfShare(): Promise<unknown> {
    const cancelled = Object.assign(new Error('cancelled'), { name: 'NotAllowedError' });
    const getDisplayMedia = vi.fn().mockRejectedValue(cancelled);
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getDisplayMedia } });
    await toggleDesktopShare();
    expect(assistantContextStore.getState().desktopStatus).toBe('Sharing cancelled');
    return getDisplayMedia.mock.calls[0]?.[0];
  }

  it('shares the picture only, unless movie mode wants to hear the film', async () => {
    expect(await constraintsOfShare()).toMatchObject({ audio: false });
    expect(await constraintsOfShare()).not.toHaveProperty('systemAudio');

    setDesktopShareAudioWanted(() => true);
    expect(await constraintsOfShare()).toMatchObject({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      systemAudio: 'include',
    });
  });
});
