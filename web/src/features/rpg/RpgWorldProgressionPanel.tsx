/**
 * How a world's heroes grow (docs/rpg/design/ability-trees.md, Q-41): the author sees the world's growth tree (its
 * paths, skills with their five ranks, abilities by tier, augments and who fits them, who retrains a hero), has the
 * World Forge's model redraft it from the lore, and adopts or discards the draft. A draft is checked first; one the
 * checker still finds wrong cannot be adopted. Campaigns made after an adoption grow on the new tree.
 */

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  rpgWorldProgressionClient,
  type RpgGrowthTreeDocument,
  type RpgTreeAbility,
  type RpgTreeRankEffect,
  type RpgWorldProgressionState,
} from './api/rpgWorldProgressionClient';
import './RpgWorldProgressionPanel.css';

function queryKey(worldId: string) {
  return ['feature', 'rpg', 'world-progression-tree', worldId] as const;
}

const EFFECT_WORDS: Record<string, (amount: number, pool: string) => string> = {
  hit: (amount) => `+${amount} to hit`,
  damage: (amount) => `+${amount} damage`,
  critical: (amount) => `critical on ${20 - amount}+`,
  defense: (amount) => `+${amount} defense`,
  check: (amount) => `+${amount} to its checks`,
  pool: (amount, pool) => `+${amount} ${pool} maximum`,
  cost: (amount) => `abilities cost ${amount} less`,
  cooldown: (amount) => `cooldowns ${amount} shorter`,
};

/** One rank's effects in words, the world's pool named: "+1 to hit, +1 damage". */
export function rankWords(effects: RpgTreeRankEffect[], pool: string): string {
  return effects.map((row) => (row.effect === 'action'
    ? row.text ?? 'a new action'
    : EFFECT_WORDS[row.effect]?.(row.amount ?? 0, pool) ?? `${row.effect} ${row.amount ?? ''}`.trim())).join(', ');
}

function statusLine(state: RpgWorldProgressionState): string {
  const proposal = state.proposal;
  if (proposal?.pending && !proposal.tree) return 'World Forge is drafting the tree from the lore: it appears here when it finishes.';
  if (proposal?.tree && proposal.findings.length) return 'The draft still has problems the checker found: redraft it, or keep the current tree.';
  if (proposal?.tree) return 'A draft is waiting: the view shows it. Adopt it, and campaigns made from now on grow on it.';
  if (state.adopted) return 'The world’s campaigns grow on this tree. Campaigns keep the tree they were made with.';
  return 'This world has no tree of its own yet, so its campaigns grow on the generic tree shown here.';
}

/** What an ability is in the tree: its tier, and a perk, a mastery or a step of a style. */
function kindWords(ability: RpgTreeAbility, style: string): string {
  const place = ability.mastery ? 'mastery' : ability.tier >= 4 ? 'capstone' : `tier ${ability.tier}`;
  return [place, ability.keeps ? 'perk' : '', style].filter(Boolean).join(' · ');
}

function TreeView({ tree, perks }: { tree: RpgGrowthTreeDocument; perks: RpgWorldProgressionState['perks'] }) {
  const skills = new Map((tree.skills ?? []).map((skill) => [skill.skill_id, skill]));
  const power = tree.pools?.power?.label ?? 'Power';
  const stamina = tree.pools?.stamina?.label ?? 'Stamina';
  const poolName = (pool?: string) => (pool === 'power' || pool === 'mana' ? power : stamina);
  const harmName = (kind: string) => tree.harm_kinds?.find((row) => row.kind === kind)?.name ?? kind;
  return (
    <div className="rpg-world-tree">
      <p className="rpg-world-tree-pools">Pools: <strong>{stamina}</strong>{tree.pools?.power?.label ? <> and <strong>{power}</strong></> : null}</p>
      {tree.powers?.length ? (
        <p className="rpg-world-tree-pools">Powers: {tree.powers.map((row) => row.name).join(', ')}
          {tree.harm_kinds?.length ? `. Kinds of harm: ${tree.harm_kinds.map((row) => (row.name === row.kind ? row.name : `${row.name} (${row.kind})`)).join(', ')}` : ''}.</p>
      ) : null}
      {(tree.paths ?? []).map((path) => {
        const abilities = (tree.abilities ?? []).filter((ability) => ability.path_id === path.path_id)
          .sort((left, right) => left.tier - right.tier);
        return (
          <section className="rpg-world-tree-path" key={path.path_id} aria-label={path.name}>
            <header>
              <h3>{path.name}</h3>
              {path.summary ? <p>{path.summary}</p> : null}
            </header>
            <ul className="rpg-world-tree-skills">
              {path.skills.map((skillId) => skills.get(skillId)).filter((skill) => skill !== undefined).map((skill) => (
                <li key={skill.skill_id}>
                  <strong>{skill.name}</strong> <small>{skill.role}{skill.checks?.length ? `: ${skill.checks.join(', ').replaceAll('_', ' ')}` : ''}</small>
                  <ol className="rpg-world-tree-ranks">
                    {skill.ranks.map((rank) => (
                      <li key={rank.rank} title={`Rank ${rank.rank}`}>
                        <span aria-hidden="true">{rank.rank}</span>
                        {rankWords(rank.effects, poolName(skill.pool))}
                      </li>
                    ))}
                  </ol>
                  {skill.styles?.length ? (
                    <ul className="rpg-world-tree-styles" aria-label={`Styles of ${skill.name}`}>
                      {skill.styles.map((style) => (
                        <li key={style.style_id}>
                          <strong>{style.name}</strong> {style.summary}{' '}
                          <small>{abilities.filter((ability) => ability.style === style.style_id && ability.requires_skill?.skill_id === skill.skill_id)
                            .map((ability) => ability.name).join(' → ')}</small>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
            <ul className="rpg-world-tree-abilities">
              {abilities.map((ability) => {
                const needs = [
                  ability.requires_skill?.skill_id ? `${skills.get(ability.requires_skill.skill_id)?.name ?? ability.requires_skill.skill_id} ${ability.requires_skill.rank ?? 1}` : '',
                  ...(ability.prerequisites ?? []).map((id) => tree.abilities?.find((row) => row.ability_id === id)?.name ?? id),
                  ability.requires_augment ? tree.augments?.find((row) => row.augment_id === ability.requires_augment)?.name ?? ability.requires_augment : '',
                ].filter(Boolean);
                const cost = Object.entries(ability.resource_cost ?? {}).filter(([, amount]) => amount > 0)
                  .map(([pool, amount]) => `${amount} ${poolName(pool)}`).join(', ');
                const style = skills.get(ability.requires_skill?.skill_id ?? '')?.styles?.find((row) => row.style_id === ability.style)?.name ?? '';
                const perk = ability.keeps ? perks[ability.keeps] : undefined;
                return (
                  <li className={ability.tier >= 4 ? 'rpg-world-tree-capstone' : undefined} key={ability.ability_id}>
                    <span className="rpg-world-tree-icon" aria-hidden="true">{ability.icon ?? '✦'}</span>
                    <span>
                      <strong>{ability.name}</strong> <small>{kindWords(ability, style)}</small>
                      <span className="rpg-world-tree-line">{ability.description}</span>
                      {perk ? <span className="rpg-world-tree-line rpg-world-tree-perk">{(ability.stronger && perk.stronger) || perk.words}</span> : null}
                      <small>{[ability.power ? `${tree.powers?.find((row) => row.source === ability.power)?.name ?? ability.power}${ability.harm ? `, ${harmName(ability.harm)}` : ''}${ability.shape && ability.shape !== 'one' ? `, ${ability.shape}` : ''}` : '', ability.keeps ? 'always at work' : cost || 'no cost', needs.length ? `needs ${needs.join(', ')}` : 'free with the path'].filter(Boolean).join(' · ')}</small>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <section className="rpg-world-tree-path" aria-label="Augments and retraining">
        <header><h3>Augments and retraining</h3></header>
        {(tree.augments ?? []).length ? (
          <>
            <p>Installed by a {tree.augment_rules?.installer?.join(' or ') || 'someone'}:</p>
            <ul className="rpg-world-tree-augments">
              {(tree.augments ?? []).map((augment) => <li key={augment.augment_id}><strong>{augment.name}</strong> {augment.description}{augment.points ? ' A point more in every turn of a fight.' : ''}</li>)}
            </ul>
          </>
        ) : <p>This world has no augments.</p>}
        <p>Retrained by a {tree.respec?.service?.join(' or ') || 'trainer'}.</p>
      </section>
    </div>
  );
}

export function RpgWorldProgressionPanel({ worldId }: { worldId: string }) {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const stateQuery = useQuery({ queryKey: queryKey(worldId), queryFn: () => rpgWorldProgressionClient.state(worldId) });
  const changed = (message: string) => (state: RpgWorldProgressionState) => {
    queryClient.setQueryData(queryKey(worldId), state);
    setFeedback(message);
  };
  const failed = (cause: unknown) => setFeedback(cause instanceof Error ? cause.message : 'The growth tree could not be updated.');
  const propose = useMutation({
    mutationFn: () => rpgWorldProgressionClient.propose(worldId),
    onSuccess: (state) => changed(state.proposal?.findings.length
      ? 'The draft is back, but the checker still found problems.'
      : 'The draft is ready to review.')(state),
    onError: failed,
  });
  const adopt = useMutation({
    mutationFn: () => rpgWorldProgressionClient.adopt(worldId),
    onSuccess: changed('Adopted: campaigns made from now on grow on this tree.'),
    onError: failed,
  });
  const discard = useMutation({
    mutationFn: () => rpgWorldProgressionClient.discard(worldId),
    onSuccess: changed('The draft was discarded.'),
    onError: failed,
  });
  const state = stateQuery.data;
  const busy = propose.isPending || adopt.isPending || discard.isPending;
  const proposal = state?.proposal ?? null;
  const shown = proposal?.tree ?? state?.adopted ?? state?.generic ?? null;
  const adoptable = Boolean(proposal?.tree) && !proposal?.findings.length;

  return (
    <section className="rpg-authoring-page rpg-world-progression" aria-label="How heroes grow">
      <div className="rpg-authoring-page-heading">
        <div>
          <p className="eyebrow">How heroes grow</p>
          <h2>The world&rsquo;s growth tree</h2>
          <p>Paths, skills with five ranks each, the abilities that branch off them, and the world&rsquo;s augments.</p>
        </div>
        <div className="rpg-visual-map-actions">
          <button type="button" disabled={busy || !state} onClick={() => propose.mutate()}>
            {propose.isPending ? 'Reading the lore…' : state?.adopted ? 'Redraft from the lore' : 'Draft from the lore'}
          </button>
          {proposal?.tree ? (
            <>
              <button type="button" disabled={busy || !adoptable} onClick={() => adopt.mutate()}>Adopt this tree</button>
              <button className="rpg-secondary-button" type="button" disabled={busy} onClick={() => discard.mutate()}>Discard</button>
            </>
          ) : null}
        </div>
      </div>
      {feedback ? <p className="rpg-authoring-feedback" aria-live="polite">{feedback}</p> : null}
      {stateQuery.isPending ? <p>Loading the growth tree…</p> : null}
      {stateQuery.isError ? <p className="rpg-world-catalog-error">{stateQuery.error instanceof Error ? stateQuery.error.message : 'Unable to load the growth tree.'}</p> : null}
      {state ? (
        <>
          <p>{statusLine(state)}</p>
          {proposal?.error ? <p className="rpg-world-catalog-error">The last draft did not finish ({proposal.error}).</p> : null}
          {proposal?.tree && proposal.findings.length ? (
            <details open>
              <summary>Still wrong after {proposal.repairs ?? 0} repair(s) ({proposal.findings.length})</summary>
              <ul>{proposal.findings.map((finding) => <li key={finding}>{finding}</li>)}</ul>
            </details>
          ) : null}
          {shown ? <TreeView tree={shown} perks={state.perks ?? {}} /> : null}
        </>
      ) : null}
    </section>
  );
}
