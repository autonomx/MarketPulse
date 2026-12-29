import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RpgSceneText, SCENE_TINTS, sceneSegments, sceneTint } from './RpgSceneText';
import { buildInteractionStoryMessages } from './rpgStoryState';
import { rpgTurnEntriesFromPayload, type RpgTurnResponseV2 } from './rpgTurnEntries';
import type { RpgHeroSummaryPreview, RpgSession } from './rpgUiTypes';

// A person's answer told as one scene (docs/rpg/design/scene-prose.md, 2 and 3).
const SCENE = 'Static tilts the licence to the lamp. "Bad frame," he says, "see Pike." He waits.';
const STATIC = 'ent:actors:brother-static';
const VOICES = [{ speaker_id: STATIC, start: 38, end: 50 }, { speaker_id: STATIC, start: 60, end: 71 }];
const names = (id: string) => (id === STATIC ? 'Brother Static' : 'Oren Pike');

describe('a narration with its quotes shown as speech', () => {
  it('cuts the text at its quotes and opens a run only when the speaker changes', () => {
    const oren = { speaker_id: 'ent:actors:oren-pike', start: 72, end: 80 };
    const segments = sceneSegments(90, [VOICES[1], oren, VOICES[0]]);
    expect(segments.map((row) => [row.kind, row.start, row.end, row.first ?? null])).toEqual([
      ['told', 0, 38, null], ['quote', 38, 50, true], ['told', 50, 60, null], ['quote', 60, 71, false],
      ['told', 71, 72, null], ['quote', 72, 80, true], ['told', 80, 90, null],
    ]);
    // Overlapping or out-of-range spans are skipped, never drawn twice.
    expect(sceneSegments(10, [{ speaker_id: STATIC, start: 2, end: 40 }])).toEqual([{ kind: 'told', start: 0, end: 10 }]);
  });

  it('marks each quote in its speaker tint, their initial on the first of a run, the quotation marks kept', () => {
    const { container } = render(<RpgSceneText text={SCENE} voices={VOICES} names={names} />);
    const quotes = Array.from(container.querySelectorAll('.rpg-scene-quote'));
    expect(quotes.map((quote) => quote.textContent)).toEqual(['B"Bad frame,"', '"see Pike."']);
    expect(quotes.every((quote) => quote.getAttribute('data-tint') === String(sceneTint(STATIC)))).toBe(true);
    expect(container.querySelectorAll('.rpg-scene-quote-who')).toHaveLength(1);
    expect(container.textContent).toBe(`${SCENE.slice(0, 38)}B${SCENE.slice(38)}`);
    expect(sceneTint(STATIC)).toBeLessThan(SCENE_TINTS);
  });

  it('sets a long speech apart and leaves text with no quotes as it was', () => {
    const speech = '"One. Two. Three. Four."';
    const { container } = render(
      <RpgSceneText text={speech} voices={[{ speaker_id: STATIC, start: 0, end: speech.length }]} names={names} />);
    expect(container.querySelector('.rpg-scene-quote-long')).not.toBeNull();
    render(<RpgSceneText text="Rain on the tin roof." names={names} />);
    expect(screen.getByText('Rain on the tin roof.')).toBeTruthy();
  });

  it('counts the engine characters, so a quote after an emoji lands on its words', () => {
    const text = 'He grins 🙂 "Fine."';
    const { container } = render(
      <RpgSceneText text={text} voices={[{ speaker_id: STATIC, start: 11, end: 18 }]} names={names} />);
    expect(container.querySelector('.rpg-scene-quote-words')?.textContent).toBe('"Fine."');
  });
});

describe('a person answering in one scene, live and after a reload', () => {
  const visible = {
    narration: SCENE,
    voices: { narration: VOICES },
    messages: [
      { kind: 'npc_dialogue', speaker: 'Brother Static', speaker_id: STATIC, text: 'Bad frame, see Pike.', in_scene: true },
      { kind: 'narration', speaker: 'Omnix (Narrator)', text: 'Your quest moves on.' },
    ],
  };

  it('shows the scene once with its quotes, never the words again as a line', () => {
    const entries = rpgTurnEntriesFromPayload('s', 'sub', 'i1', { visible_response: visible } as unknown as RpgTurnResponseV2);
    expect(entries.map((entry) => [entry.messageKind, entry.text])).toEqual([
      ['narration', SCENE], ['narration', 'Your quest moves on.'],
    ]);
    expect(entries[0].voices).toEqual(VOICES);
    expect(entries[0].quoteNames).toEqual({ [STATIC]: 'Brother Static' });
  });

  it('shows the same after a reload, from the stored turn', () => {
    const session = { runtime_state: { recent_interactions: [{ interaction_id: 'i1', player_input: 'Look at it?',
      visible_response: visible }] } } as unknown as RpgSession;
    const hero = { avatar: 'L', name: 'Lonewarrior' } as RpgHeroSummaryPreview;
    const shown = buildInteractionStoryMessages(session, hero);
    expect(shown.map((row) => [row.messageKind, row.text])).toEqual([
      ['player', 'Look at it?'], ['narration', SCENE], ['narration', 'Your quest moves on.'],
    ]);
    expect(shown[1].voices).toEqual(VOICES);
    expect(shown[1].quoteNames?.[STATIC]).toBeTruthy();
  });

  it('shows an older turn as it was: the narrators action, then the persons line', () => {
    const older = { narration: 'He leans in.', messages: [
      { kind: 'npc_dialogue', speaker: 'Brother Static', speaker_id: STATIC, text: 'Bad frame.' }] };
    const entries = rpgTurnEntriesFromPayload('s', 'sub', 'i2', { visible_response: older } as unknown as RpgTurnResponseV2);
    expect(entries.map((entry) => [entry.messageKind, entry.text])).toEqual([
      ['narration', 'He leans in.'], ['npc_dialogue', 'Bad frame.'],
    ]);
  });
});
