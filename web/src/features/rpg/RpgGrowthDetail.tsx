import type { RpgLoadoutActionRequest } from './api/rpgSessionClient';
import {
  GROWTH_STATE_WORDS,
  abilityCostLine,
  abilityLastingLines,
  abilityPerkLines,
  abilityPowerLines,
  freeHotbarSlot,
  plural,
  wayLine,
  type GrowthNodeState,
  type GrowthPath,
  type GrowthTree,
} from './rpgGrowthModel';

/** What the detail pane shows: a skill's rank, or an ability. */
export type GrowthSelection = { kind: 'rank'; skillId: string; rank: number } | { kind: 'ability'; abilityId: string };

interface DetailAction {
  label: string;
  primary?: boolean;
  run: () => void;
}

/** The selected node: what it does, what it needs, the whole way to it, and Buy. The list and the star view share it. */
export function RpgGrowthDetail({ disabled, onAct, onGrow, onSelectCommand, path, selection, tree }: {
  disabled: boolean;
  onAct: (request: RpgLoadoutActionRequest, words: string) => void;
  onGrow: (choice: string, words: string) => void;
  onSelectCommand: (command: string) => void;
  path: GrowthPath;
  selection: GrowthSelection | undefined;
  tree: GrowthTree;
}) {
  let eyebrow = 'Select a node';
  let title = 'Nothing selected';
  let state: GrowthNodeState | undefined;
  const lines: string[] = [];
  let needs: string[] = [];
  let way = '';
  const actions: DetailAction[] = [];

  const skill = selection?.kind === 'rank' ? path.skills.find((row) => row.id === selection.skillId) : undefined;
  const rank = selection?.kind === 'rank' ? skill?.ranks.find((row) => row.rank === selection.rank) : undefined;
  const ability = selection?.kind === 'ability' ? path.abilities.find((row) => row.id === selection.abilityId) : undefined;
  if (skill && rank) {
    eyebrow = `${skill.name} · rank ${rank.rank} of 5`;
    title = rank.effects || `${skill.name} ${rank.rank}`;
    state = rank.state;
    if (skill.description) lines.push(skill.description);
    lines.push('A rank costs 1 point, once its practice is full: practice comes from using the skill.');
    needs = rank.needs.map((row) => row.words);
    if (rank.state === 'locked' && rank.way) way = wayLine(rank.way);
    if (rank.state === 'buy') {
      actions.push({ label: `Buy rank ${rank.rank} · 1 point`, primary: true, run: () => onGrow(`skill:${skill.id}`, `put a point in ${skill.name}`) });
    }
    if (skill.practice.canPractise) {
      actions.push({ label: 'Practise for an hour', run: () => onSelectCommand(`practise ${skill.name}`) });
    }
  } else if (ability) {
    const style = path.skills.flatMap((row) => row.styles).find((row) => row.id === ability.style);
    const rung = ability.mastery ? 'Mastery' : ability.capstone ? 'Capstone ability' : `Tier ${ability.tier} ability`;
    eyebrow = [style?.name, rung, plural(ability.points, 'point')].filter(Boolean).join(' · ');
    title = `${ability.icon} ${ability.name}`;
    state = ability.state;
    if (ability.description) lines.push(ability.description);
    if (ability.perk) lines.push(...abilityPerkLines(ability));
    else lines.push(ability.kind === 'active' ? abilityCostLine(ability) : 'Always on.');
    if (ability.mends) lines.push(ability.mends);
    lines.push(...abilityPowerLines(ability), ...abilityLastingLines(ability));
    if (ability.augmentName) lines.push(`Works only with ${ability.augmentName} installed.`);
    needs = ability.needs.map((row) => row.words);
    // What a single step asks is said by its needs already; the way is for what lies further off.
    if (ability.state === 'locked' && ability.way && (ability.way.steps.length > 1 || ability.way.ranks.length)) way = wayLine(ability.way);
    if (ability.state === 'buy') {
      actions.push({ label: `Learn · ${plural(ability.points, 'point')}`, primary: true, run: () => onGrow(`ability:${ability.id}`, `learn ${ability.name}`) });
    }
    if (ability.state === 'owned' && ability.kind === 'active') {
      actions.push({
        label: ability.held ? 'Let go' : ability.ends ? `Use · ends ${ability.ends}` : 'Use',
        primary: true,
        run: () => onAct(
          { action: ability.held ? 'let_go' : 'use_ability', ability_id: ability.id, ability_name: ability.name },
          `${ability.held ? 'let go of' : 'use'} ${ability.name}`,
        ),
      });
      const slot = freeHotbarSlot(tree);
      if (!ability.hotbarSlot && slot) {
        actions.push({
          label: 'Put on hotbar',
          run: () => onAct({ action: 'assign_hotbar', ability_id: ability.id, hotbar_slot: slot }, `put ${ability.name} on the hotbar`),
        });
      }
    }
  }

  return (
    <aside className="rpg-growth-detail" aria-label="Selected node" aria-live="polite">
      <p className="eyebrow">{eyebrow}</p>
      <h4>{title}</h4>
      {state ? <span className={`rpg-growth-badge rpg-growth-${state}`}>{GROWTH_STATE_WORDS[state]}</span> : null}
      {lines.map((line) => <p key={line}>{line}</p>)}
      {needs.length && state === 'locked' ? (
        <div className="rpg-growth-needs">
          <strong>Needs</strong>
          <ul>{needs.map((need) => <li key={need}>{need}</li>)}</ul>
          {way ? <p className="rpg-growth-way">The whole way: {way}.</p> : null}
        </div>
      ) : null}
      {state === 'closed' ? needs.map((need) => <p key={need}>{need}</p>) : null}
      {!selection ? <p>Select a rank or an ability to see what it does and what it needs.</p> : null}
      {actions.length ? (
        <div className="rpg-growth-actions">
          {actions.map((action) => (
            <button
              className={action.primary ? 'rpg-primary-button' : 'rpg-secondary-button'}
              disabled={disabled}
              key={action.label}
              onClick={action.run}
              type="button"
            >
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </aside>
  );
}
