import { describe, expect, it } from 'vitest';
import type { RpgWorldExtra } from './api/rpgWorldExtrasClient';
import { leftProblem, publishRefusal, setupRefusal, worldNextStep, type NextStepFacts } from './rpgWorldNextStep';

const targets = ['regions', 'actors', 'opening_scenarios'];
const run = (status: string, progress: Record<string, unknown> = {}) => ({
  status, progress: { target_topic_ids: targets, total_topics: 3, completed_topics: 3, accepted_topics: 3, ...progress },
});
const step = (facts: Partial<NextStepFacts>) => worldNextStep({ loaded: true, published: false, imported: false, ...facts });
const extra = (id: RpgWorldExtra['id'], label: string, status: RpgWorldExtra['status'], reason: RpgWorldExtra['reason'] = ''): RpgWorldExtra => (
  { id, label, status, reason });

describe('worldNextStep', () => {
  it('says nothing about a world before it is read', () => {
    expect(worldNextStep({ loaded: false, imported: false })).toMatchObject({ title: 'Loading…', busy: true });
    expect(worldNextStep({ loaded: false, imported: false }).action).toBeUndefined();
    expect(step({ published: undefined }).title).toBe('Loading…');
  });

  it('asks for the style where it can be looked at, and never over unsaved edits', () => {
    expect(step({ profileStatus: 'review_required' }).action).toMatchObject({ id: 'open-generation' });
    expect(step({ profileStatus: 'review_required', profileShown: true }).action).toEqual({ id: 'approve', label: 'Approve the world’s style' });
    expect(step({ profileStatus: 'review_required', profileShown: true, profileUnsaved: true }).action).toBeUndefined();
    expect(step({ profileStatus: 'approved' }).action).toMatchObject({ id: 'generate' });
  });

  it('shows how far the writing is, and offers to go on when it stopped', () => {
    const writing = step({ run: run('running', { completed_topics: 1 }) });
    expect(writing).toMatchObject({ stage: 'Generate', percent: 33, busy: true });
    expect(writing.action).toBeUndefined();
    expect(step({ run: run('failed', { completed_topics: 1 }) }).action).toMatchObject({ id: 'continue' });
  });

  it('writes what failed first, then asks for decisions, then publishes', () => {
    const both = step({ run: run('review', { failed_topic_ids: ['actors'], flagged_topic_ids: ['regions'] }) });
    expect(both.action).toEqual({ id: 'retry', label: 'Try 1 topic again' });
    expect(both.other).toMatchObject({ id: 'review' });
    expect(step({ run: run('review', { flagged_topic_ids: ['regions', 'actors'] }) }).action).toEqual({ id: 'review', label: 'Review 2 topics' });
    expect(step({ run: run('review', { stale_topic_ids: ['actors'] }) }).action).toMatchObject({ id: 'update-stale' });
    expect(step({ run: run('review', { kept_previous_topic_ids: ['actors'] }) }).action).toMatchObject({ id: 'review' });
    const ready = step({ run: run('review') });
    expect(ready).toMatchObject({ stage: 'Publish', title: 'Your world is ready to publish.', action: { id: 'publish', label: 'Publish world' } });
    expect(ready.detail).toContain('All 3 topics are done.');
  });

  it('writes topics the world cannot launch without before it is published', () => {
    expect(step({ run: run('review'), unwritten: { required: 1, optional: 1 } }).action).toEqual({ id: 'write-rest', label: 'Generate the 2 topics left' });
    const optional = step({ run: run('review'), unwritten: { required: 0, optional: 2 } });
    expect(optional.action).toMatchObject({ id: 'publish' });
    expect(optional.other).toMatchObject({ id: 'write-rest' });
  });

  it('offers a published world its extras, and play in any case', () => {
    const published = { published: true, run: run('ready') };
    const missing = step({ ...published, extras: [extra('maps', 'Maps', 'missing'), extra('main_story', 'Main story', 'made')] });
    expect(missing).toMatchObject({ stage: 'Add extras', action: { id: 'extras' }, other: { id: 'play' } });
    expect(missing.detail).toContain('make its maps.');
    const making = step({ ...published, extras: [extra('maps', 'Maps', 'making'), extra('main_story', 'Main story', 'queued')], extrasRunning: true });
    expect(making).toMatchObject({ title: 'Making the maps…', busy: true, other: { id: 'play' } });
    const failed = step({ ...published, extras: [extra('maps', 'Maps', 'failed', 'model_unavailable')] });
    expect(failed).toMatchObject({ stage: 'Play', action: { id: 'play' }, other: { id: 'extras' } });
    expect(step({ ...published, extras: [extra('maps', 'Maps', 'made')] })).toMatchObject({ stage: 'Play', action: { id: 'play' } });
    expect(step({ ...published, extrasUnknown: true }).action).toMatchObject({ id: 'play' });
  });

  it('sends a shared world to its adoption, and an imported one straight to play', () => {
    expect(step({ toAdopt: true, published: true }).action).toEqual({ id: 'play', label: 'Review & adopt' });
    expect(step({ imported: true }).action).toMatchObject({ id: 'play' });
    expect(step({ archived: true, published: true }).action).toBeUndefined();
  });
});

describe('publishRefusal', () => {
  const refused = (detail: string) => publishRefusal(new Error(`Omnix API request failed with status 409: ${detail}`));

  it('names the entry a check refused, so it can be opened', () => {
    const { problems } = refused('objective_named_claim_integrity_failed:unresolved_objective_named_claim:ent:networks:002:historical_context:Drowned Gallery');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ sectionId: 'networks', entityId: 'ent:networks:002' });
    expect(problems[0].text).toBe('Networks 002 mentions “Drowned Gallery”, but nothing in this world has exactly that name.');
  });

  it('lists each fault of a refusal that has several', () => {
    const { problems, text } = refused('world_forge_integrity_failed:causal_link_conflicts:publication:ent:causal_links:003::<missing>;causal_cycle:ent:causal_links:004');
    expect(text).toContain('2 things');
    expect(problems.map((row) => row.entityId)).toEqual(['ent:causal_links:003', 'ent:causal_links:004']);
  });

  it('counts what is still undecided or unwritten', () => {
    const { problems } = refused('world_generation_requires_review:{"flagged_topic_ids":["a","b"],"failed_topic_ids":["c"]}');
    expect(problems.map((row) => row.text)).toEqual(['2 topics still need a decision.', '1 topic has not been written.']);
  });

  it('gives each problem of whole topics the button that settles it, once', () => {
    const { fixable, problems } = refused('world_generation_requires_review:{"flagged_topic_ids":["a"],"missing_authoring_topic_ids":["a","b"],"dependency_hash_mismatches":[{"topic_id":"b","dependency_id":"a"}],"authorship_failures":[{"topic_id":"c"}]}');
    expect(fixable).toBeUndefined();
    expect(problems.map((row) => row.action)).toEqual([
      { id: 'review', label: 'Review', topicIds: ['a'] },
      { id: 'rewrite', label: 'Write it again', topicIds: ['b'] },
      { id: 'rewrite', label: 'Write it again', topicIds: ['c'] },
    ]);
  });

  it('says what a fix left by the entry’s own name', () => {
    expect(leftProblem({
      code: 'unresolved_objective_named_claim', mentioned_name: 'Drowned Gallery', entity_name: 'The Vigil Chain', named_entity_id: 'ent:networks:002',
    })).toEqual({
      text: 'The Vigil Chain mentions “Drowned Gallery”, but nothing in this world has exactly that name.', sectionId: 'networks', entityId: 'ent:networks:002',
    });
    expect(leftProblem({ code: 'no_effect', message: 'It needs an effect.' })).toEqual({ text: 'It needs an effect.' });
    expect(leftProblem({ code: 'world_play_section', finding: 'play_section_unknown_person:routines:npc:nobody', message: 'x' }))
      .toEqual({ text: 'Unknown person · routines · npc · nobody', sectionId: 'play' });
  });

  it('says what is wrong with how the world plays, and offers to fix it', () => {
    const { fixable, problems } = refused('world_play_sections_invalid:politics:ent:groups:001: its shares do not sum to 100,politics:ent:groups:004: held by one, not two');
    expect(fixable).toBe(true);
    expect(problems).toEqual([
      { text: 'Groups 001 (politics): its shares do not sum to 100', sectionId: 'groups', entityId: 'ent:groups:001' },
      { text: 'Groups 004 (politics): held by one, not two', sectionId: 'groups', entityId: 'ent:groups:004' },
    ]);
  });

  it('offers to look into a refusal by any other check, and not into one that is no check', () => {
    expect(refused('world_release_hash_mismatch')).toMatchObject({ fixable: true, text: 'Omnix checked the finished world and could not publish it.' });
    expect(refused('world_generation_active').fixable).toBeUndefined();
    expect(publishRefusal(new Error('Failed to fetch'))).toEqual({ text: 'Failed to fetch', problems: [] });
    expect(setupRefusal(new Error('Failed to fetch'), 'No.')).toEqual({ text: 'No.', problems: [{ text: 'Failed to fetch' }] });
    expect(setupRefusal(new Error('Omnix API request failed with status 409: world_adoption_required'), 'No.').problems[0].text)
      .not.toContain('_');
  });
});
