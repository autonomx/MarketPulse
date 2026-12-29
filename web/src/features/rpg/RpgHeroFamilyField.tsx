import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from './api/gateway';
import {
  HERO_FAMILY_MOST,
  HERO_KIN_NAME_MAX_CHARS,
  HERO_KIN_WHO,
  KIN_PRONOUNS,
  PARENTS_STATES,
  heroFamilyFromProposal,
  heroFamilyProblem,
  type HeroBand,
  type HeroFamily,
  type HeroKinWho,
  type KinPronouns,
  type PartnerState,
} from './rpgHeroFamily';

/**
 * The wizard's family step (family.md, section 9): the hero's age and up to three relatives, all optional.
 * With a world and the player's words about their hero, the model may propose a family from them; code checks
 * it can be made whole, and it only fills the form, for the player to keep, edit or clear.
 */
export function RpgHeroFamilyField({ className, value, onChange, suggest }: {
  className: string;
  value: HeroFamily;
  onChange: (value: HeroFamily) => void;
  suggest?: { worldId: string; words: string };
}) {
  const [note, setNote] = useState('');
  const propose = useMutation({
    mutationFn: async (asked: { worldId: string; words: string }) => {
      const { data, error } = await api.POST('/api/rpg/worlds/{world_id}/hero-family/proposal', {
        params: { path: { world_id: asked.worldId } },
        body: { words: asked.words },
      });
      if (error || !data) throw new Error('No family could be suggested now.');
      return data;
    },
    onSuccess: (answer) => {
      const family = heroFamilyFromProposal(answer.family);
      if (family) {
        onChange(family);
        setNote(family.relatives.length ? 'Suggested from your background. Edit or remove any of them.' : 'Your background suggests no kin.');
      } else {
        setNote(`No family fit your background${answer.refused ? `: ${answer.refused}` : ''}.`);
      }
    },
    onError: (cause) => setNote(cause instanceof Error ? cause.message : 'No family could be suggested now.'),
  });
  const problem = heroFamilyProblem(value);
  const parents = value.relatives.filter((row) => row.who === 'parent').length;
  const set = (index: number, patch: Partial<HeroFamily['relatives'][number]>) =>
    onChange({ ...value, relatives: value.relatives.map((row, at) => (at === index ? { ...row, ...patch } : row)) });
  return (
    <fieldset className={className}>
      <legend>Family (optional)</legend>
      <label>
        <span>Your hero is</span>
        <select value={value.band} onChange={(event) => onChange({ ...value, band: event.target.value as HeroBand })}>
          <option value="adult">an adult</option>
          <option value="elder">an elder</option>
        </select>
      </label>
      {value.relatives.map((row, index) => (
        <div className="rpg-create-kin-row" key={index}>
          <select aria-label={`Relative ${index + 1}`} value={row.who}
            onChange={(event) => set(index, { who: event.target.value as HeroKinWho })}>
            {HERO_KIN_WHO.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <input aria-label={`Relative ${index + 1} name`} value={row.name} maxLength={HERO_KIN_NAME_MAX_CHARS}
            placeholder="Their name" onChange={(event) => set(index, { name: event.target.value })} />
          <select aria-label={`Relative ${index + 1} pronouns`} value={row.pronouns ?? ''}
            onChange={(event) => set(index, { pronouns: (event.target.value || undefined) as KinPronouns | undefined })}>
            <option value="">pronouns not said</option>
            {KIN_PRONOUNS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
          {row.who === 'step_parent' ? (
            <>
              <select aria-label={`Relative ${index + 1} bond`} value={row.state ?? 'wed'}
                onChange={(event) => set(index, { state: event.target.value as 'wed' | 'couple' | 'separated' })}>
                <option value="wed">married to your parent</option>
                <option value="couple">your parent's partner</option>
                <option value="separated">separated from your parent</option>
              </select>
              <label><input type="checkbox" checked={row.raised === true}
                onChange={(event) => set(index, { raised: event.target.checked })} /> raised you</label>
            </>
          ) : null}
          {row.who === 'child' && value.band === 'elder' ? (
            <label><input type="checkbox" checked={row.grown === true}
              onChange={(event) => set(index, { grown: event.target.checked })} /> grown</label>
          ) : null}
          <button type="button" onClick={() => onChange({ ...value, relatives: value.relatives.filter((_, at) => at !== index) })}>
            Remove
          </button>
        </div>
      ))}
      {parents === 2 ? (
        <label>
          <span>Your parents were</span>
          <select value={value.parents ?? 'wed'} onChange={(event) => onChange({ ...value, parents: event.target.value as PartnerState })}>
            {PARENTS_STATES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      ) : null}
      {value.relatives.length < HERO_FAMILY_MOST ? (
        <button type="button" onClick={() => onChange({ ...value, relatives: [...value.relatives, { who: 'parent', name: '' }] })}>
          Add a relative
        </button>
      ) : null}
      {suggest ? (
        <button type="button" disabled={propose.isPending || !suggest.words.trim()}
          onClick={() => { setNote(''); propose.mutate(suggest); }}>
          {propose.isPending ? 'Suggesting…' : 'Suggest from my background'}
        </button>
      ) : null}
      {note ? <small role="status">{note}</small> : null}
      <small>{problem || 'People of the world, who live and remember like anyone. A young child lives with your spouse or another relative chosen here.'}</small>
    </fieldset>
  );
}
