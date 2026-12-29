import { describe, expect, it } from 'vitest';

import {
  StableClauseAccumulator,
  mergeStreamText,
  sanitizeLiveVoiceSpokenText,
} from './live-voice-clause-stabilizer';

describe('stable live voice clauses', () => {
  it('commits strong terminal punctuation incrementally', () => {
    const accumulator = new StableClauseAccumulator({ minimumClauseCharacters: 12 });

    expect(accumulator.append('This is the first complete thought.', 0)).toEqual([
      { text: 'This is the first complete thought.', reason: 'strong-boundary' },
    ]);
    expect(accumulator.pendingText()).toBe('');
  });

  it('uses a bounded 55 ms deadline for the first spoken clause by default', () => {
    const accumulator = new StableClauseAccumulator();

    expect(accumulator.append('Start speaking now with enough text', 0)).toEqual([]);
    expect(accumulator.takeReady(54)).toEqual([]);
    expect(accumulator.takeReady(56)).toEqual([
      { text: 'Start speaking now with enough', reason: 'deadline' },
    ]);
    expect(accumulator.pendingText()).toBe('text');
  });

  it('ends a reply\'s first clauses at every sentence, however short', () => {
    // Played as made with nothing to check them against, packed short sentences lost words ("Right. No. Not really.
    // I had one once," played "Right." and near-silence); one take per sentence heard 96.7% of words against 88.7%.
    const accumulator = new StableClauseAccumulator({
      firstClauseMinimumCharacters: 8,
      firstClauseDeadlineMs: 20,
    });

    expect(accumulator.append('Right.', 0)).toEqual([{ text: 'Right.', reason: 'strong-boundary' }]);
    expect(accumulator.append(' No. Not really. I had one once, a long time ago.', 5)).toEqual([
      { text: 'No.', reason: 'strong-boundary' },
      { text: 'Not really.', reason: 'strong-boundary' },
      { text: 'I had one once, a long time ago.', reason: 'strong-boundary' },
    ]);
    // From the fourth clause on, audio is queued ahead and checked, so short sentences pack together again.
    expect(accumulator.append(' Then it went wrong.', 10)).toEqual([]);
    expect(accumulator.append(' So I stopped.', 12)).toEqual([
      { text: 'Then it went wrong. So I stopped.', reason: 'strong-boundary' },
    ]);
  });

  it('returns to the 140 ms policy after the first clause', () => {
    const accumulator = new StableClauseAccumulator();

    expect(accumulator.append('First clause.', 0)).toEqual([
      { text: 'First clause.', reason: 'strong-boundary' },
    ]);
    expect(accumulator.append('The second clause has enough words to split', 10)).toEqual([]);
    expect(accumulator.takeReady(149)).toEqual([]);
    expect(accumulator.takeReady(151)).toEqual([
      { text: 'The second clause has enough words to', reason: 'deadline' },
    ]);
    expect(accumulator.pendingText()).toBe('split');
  });

  it('does not hand the engine fragments too short to be spoken reliably after the first clause', () => {
    const accumulator = new StableClauseAccumulator();
    expect(accumulator.append('Hey Ehsan!', 0)).toEqual([{ text: 'Hey Ehsan!', reason: 'strong-boundary' }]);

    // Both came out nearly silent as "can't complain." and "after all the" + "work stress,".
    expect(accumulator.append("Doing good yaar, can't complain.", 10)).toEqual([
      { text: "Doing good yaar, can't complain.", reason: 'strong-boundary' },
    ]);
    expect(accumulator.append('after all the', 20)).toEqual([]);
    expect(accumulator.takeReady(1_000)).toEqual([]);
    expect(accumulator.append('work stress, just need to chill', 1_010)).toEqual([
      { text: 'after all the work stress,', reason: 'stable-boundary' },
    ]);
  });

  it('keeps the first clause fast: it alone may be short', () => {
    const accumulator = new StableClauseAccumulator();
    expect(accumulator.append('Hey Ehsan!', 0)).toEqual([{ text: 'Hey Ehsan!', reason: 'strong-boundary' }]);
  });

  it('uses lookahead before committing weaker punctuation', () => {
    const accumulator = new StableClauseAccumulator({
      minimumClauseCharacters: 12,
      stableLookaheadCharacters: 12,
    });

    expect(accumulator.append('There are two options,', 0)).toEqual([]);
    expect(accumulator.append('and the safer one keeps state isolated.', 50)).toEqual([
      { text: 'There are two options,', reason: 'stable-boundary' },
      { text: 'and the safer one keeps state isolated.', reason: 'strong-boundary' },
    ]);
  });

  it('caps later narrative clauses before late punctuation without losing words', () => {
    const accumulator = new StableClauseAccumulator();
    expect(accumulator.append('Opening line.', 0)).toEqual([
      { text: 'Opening line.', reason: 'strong-boundary' },
    ]);
    const source = 'I was a kid who loved stories and I would stay up late imagining every strange place those stories might take me.';

    const clauses = [
      ...accumulator.append(source, 10),
      ...accumulator.flush(),
    ];

    expect(clauses.length).toBeGreaterThan(1);
    expect(clauses[0]?.reason).toBe('maximum');
    expect(clauses.every((clause) => clause.text.length <= 64)).toBe(true);
    expect(clauses.map((clause) => clause.text).join(' ')).toBe(source);
    expect(clauses.map((clause) => clause.text).join(' ')).toContain('I was a kid who loved stories');
  });

  it('does not split decimals, abbreviations, URLs, or unclosed parentheses', () => {
    const accumulator = new StableClauseAccumulator({
      minimumClauseCharacters: 8,
      maximumClauseCharacters: 200,
    });

    expect(accumulator.append('Use version 2.5 and ask Dr. Smith to check (the URL https://example.com/a.b', 0)).toEqual([]);
    expect(accumulator.append('after the call).', 50)).toEqual([
      {
        text: 'Use version 2.5 and ask Dr. Smith to check (the URL https://example.com/a.b after the call).',
        reason: 'strong-boundary',
      },
    ]);
  });

  it('does not commit punctuation inside an unfinished quotation', () => {
    const straight = new StableClauseAccumulator({ minimumClauseCharacters: 8 });
    expect(straight.append('He said, "Wait. I need to explain', 0)).toEqual([]);
    expect(straight.append('before we decide."', 50)).toEqual([
      {
        text: 'He said, "Wait. I need to explain before we decide."',
        reason: 'strong-boundary',
      },
    ]);

    const curly = new StableClauseAccumulator({ minimumClauseCharacters: 8 });
    expect(curly.append('She replied, “Not yet. There is more', 0)).toEqual([]);
    expect(curly.append('to consider.”', 50)).toEqual([
      {
        text: 'She replied, “Not yet. There is more to consider.”',
        reason: 'strong-boundary',
      },
    ]);
  });

  it('commits a safe fallback when the latency deadline expires', () => {
    const accumulator = new StableClauseAccumulator({
      minimumClauseCharacters: 12,
      deadlineMs: 100,
    });

    expect(accumulator.append('This answer has enough words for a safe deadline split', 0)).toEqual([]);
    expect(accumulator.takeReady(101)).toEqual([
      { text: 'This answer has enough words for a safe deadline', reason: 'deadline' },
    ]);
    expect(accumulator.pendingText()).toBe('split');
  });

  it('flushes the unspoken tail only at stream end', () => {
    const accumulator = new StableClauseAccumulator();
    accumulator.append('A final short tail', 0);
    expect(accumulator.flush()).toEqual([{ text: 'A final short tail', reason: 'stream-end' }]);
    expect(accumulator.flush()).toEqual([]);
  });

  it('merges punctuation chunks without introducing spoken spacing artifacts', () => {
    expect(mergeStreamText('Hello', '.')).toBe('Hello.');
    expect(mergeStreamText('Use', '(carefully')).toBe('Use (carefully');
  });

  it('removes screenplay annotations, stacked fillers, markdown, and emoji', () => {
    const malformed = 'Hmm... *(soft pause, typing sounds implied)* Um, okay—trying this out feels weirdly fun? '
      + '*(nervous little "hehe...")* Like... *(sighs lightly, playful tone)* honestly? '
      + 'I love that you asked. *(tilts head gently, curious)* It feels *surprisingly* natural. 😅';

    expect(sanitizeLiveVoiceSpokenText(malformed)).toBe(
      'okay—trying this out feels weirdly fun? Like... honestly? '
      + 'I love that you asked. It feels surprisingly natural.',
    );
  });

  it.each([
    ['Haha. So what kind of stuff are you into then?', 'So what kind of stuff are you into then?'],
    ['Haha! My brother is handling the fish pond.', 'My brother is handling the fish pond.'],
    ['Hahaha, my brother is handling the fish pond.', 'my brother is handling the fish pond.'],
    ['Haha yeah man, that is crazy.', 'yeah man, that is crazy.'],
    ['Hehe, my brother is handling the fish pond.', 'my brother is handling the fish pond.'],
    ['Ha ha. That is crazy.', 'That is crazy.'],
    ['Haha. Hehe. That is crazy.', 'That is crazy.'],
  ])('does not open a phrase with written laughter, which brings on a wrong voice: %s', (written, spoken) => {
    expect(sanitizeLiveVoiceSpokenText(written)).toBe(spoken);
  });

  it.each(['Haha.', 'Hahaha!', 'Hehe', 'haha...'])('drops a phrase that is only written laughter: %s', (written) => {
    expect(sanitizeLiveVoiceSpokenText(written)).toBe('');
  });

  it.each([
    'It is not for everyone, you know? Haha.',
    'It is not for everyone, you know? Haha. My brother is handling it.',
    'Been too long since I went there last time haha.',
    'Lol, my brother is handling the fish pond.',
    'Ha. That is what I thought.',
    'Hahn is a common surname.',
    'He said he would come.',
  ])('keeps laughter later in a phrase, and words that only look like it: %s', (written) => {
    expect(sanitizeLiveVoiceSpokenText(written)).toBe(written);
  });

  it('commits what follows dropped laughter as the clause', () => {
    const accumulator = new StableClauseAccumulator();

    expect(accumulator.append('Haha. So what kind of stuff are you into then?', 0)).toEqual([
      { text: 'So what kind of stuff are you into then?', reason: 'strong-boundary' },
    ]);
  });

  it('preserves ordinary parenthetical language while removing stage directions', () => {
    expect(sanitizeLiveVoiceSpokenText(
      'The result (after normalization) is stable. (sighs lightly) That is *actually* useful.',
    )).toBe('The result (after normalization) is stable. That is actually useful.');
  });

  // Spans from a real call's replies (2026-11-29): the actions were read aloud.
  it.each([
    ['*leans back on her chair, smirking slightly* Tell me why.', 'Tell me why.'],
    ['*Snorts*, like I care.', 'like I care.'],
    ['*grins wickedly while spinning a wrench in my hand* Ohhh.', 'Ohhh.'],
    ['Either way. *grins, tapping my fingers on the desk* Keep up.', 'Either way. Keep up.'],
    ['Fine (leans in) okay.', 'Fine okay.'],
    ['*she slowly turns to the window and waits*', ''],
  ])('does not speak an action written between asterisks: %s', (written, spoken) => {
    expect(sanitizeLiveVoiceSpokenText(written)).toBe(spoken);
  });

  it.each([
    ['If it’s got *something* in it, fine.', 'If it’s got something in it, fine.'],
    ['Either way—*kaboom!* —I’m not giving up.', 'Either way—kaboom! —I’m not giving up.'],
    ['You think someone can just *look at me* like that?', 'You think someone can just look at me like that?'],
    ['Build *that actually works* first.', 'Build that actually works first.'],
    ['It costs a lot (which is fine) today.', 'It costs a lot (which is fine) today.'],
    ['Five * three is fifteen.', 'Five three is fifteen.'],
  ])('speaks emphasis and asides as words, never an asterisk: %s', (written, spoken) => {
    expect(sanitizeLiveVoiceSpokenText(written)).toBe(spoken);
  });

  it('does not cut a clause inside an action, so the whole action is dropped', () => {
    const accumulator = new StableClauseAccumulator({ minimumClauseCharacters: 12, deadlineMs: 100 });

    expect(accumulator.append('Okay then, so. *leans forward, smirking with a flash of teeth, eyes', 0)).toEqual([
      { text: 'Okay then, so.', reason: 'strong-boundary' },
    ]);
    expect(accumulator.takeReady(101)).toEqual([]);
    expect(accumulator.append('glinting under the dim light* Let’s see.', 150)).toEqual([
      { text: 'Let’s see.', reason: 'strong-boundary' },
    ]);
  });

  it('drops annotation-only clauses before they reach delivery or TTS', () => {
    const accumulator = new StableClauseAccumulator({ minimumClauseCharacters: 4 });

    expect(accumulator.append('*(soft pause)*', 0)).toEqual([]);
    expect(accumulator.flush()).toEqual([]);
  });
});
