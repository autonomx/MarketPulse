import { afterEach, describe, expect, it, vi } from 'vitest';
import { RPG_AWAY_MS } from '../useRpgResumeAfterAway';
import { openingPlace, readFrontCard, readOpeningMemory, writeFrontCard, writeOpeningMemory } from './openingMemory';

const now = Date.parse('2026-12-24T12:00:00Z');
const editor = { worldId: 'world:one' } as unknown as Parameters<typeof openingPlace>[0]['editorRoute'];
const inCampaign = (awayMs: number) => ({ at: 'campaign' as const, id: 'one', seen: now - awayMs });

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe('where the RPG opens', () => {
  it.each([
    ['a world being edited, whatever the tab remembers', editor, inCampaign(0), { page: 'worlds' }],
    ['the title screen they chose', null, { at: 'title' as const }, { page: 'title' }],
    ['the campaign they were in a moment ago', null, inCampaign(RPG_AWAY_MS - 1), { page: 'campaign', id: 'one' }],
    ['the title screen after ten minutes away', null, inCampaign(RPG_AWAY_MS), { page: 'title' }],
    ['the title screen in a new tab', null, null, { page: 'title' }],
  ])('opens %s', (_what, editorRoute, memory, place) => {
    expect(openingPlace({ editorRoute, memory, now })).toEqual(place);
  });

  it('keeps a tab\'s memory apart from the card in front, and takes nothing broken', () => {
    writeOpeningMemory({ at: 'campaign', id: 'one', seen: 5 });
    writeFrontCard('two');
    expect(readOpeningMemory()).toEqual({ at: 'campaign', id: 'one', seen: 5 });
    expect(readFrontCard()).toBe('two');

    for (const broken of ['{', '7', '{"at":"campaign","id":""}', '{"at":"campaign","id":"one"}', '{"at":"else"}']) {
      window.sessionStorage.setItem('omnix:rpg:opening', broken);
      expect(readOpeningMemory()).toBeNull();
    }
  });

  it('opens the title screen where the browser keeps nothing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    writeOpeningMemory({ at: 'title' });
    writeFrontCard('one');
    expect(readOpeningMemory()).toBeNull();
    expect(readFrontCard()).toBe('');
  });
});
