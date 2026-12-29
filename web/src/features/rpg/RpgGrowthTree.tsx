import { useMemo, useState } from 'react';
import type { RpgLoadoutActionRequest } from './api/rpgSessionClient';
import { RpgGrowthDetail, type GrowthSelection } from './RpgGrowthDetail';
import { RpgGrowthPractice } from './RpgGrowthPractice';
import { RpgGrowthServices } from './RpgGrowthServices';
import { RpgGrowthStars } from './RpgGrowthStars';
import { rpgGrowthView, setRpgGrowthView, type GrowthViewKind } from './rpgGrowthViewSetting';
import {
  GROWTH_STATE_WORDS,
  abilityLabel,
  layoutPath,
  needsLine,
  plural,
  type GrowthAbility,
  type GrowthBranch,
  type GrowthPath,
  type GrowthSkill,
  type GrowthTree,
} from './rpgGrowthModel';
import './RpgGrowthTree.css';

export interface RpgGrowthTreeProps {
  tree: GrowthTree | undefined;
  disabled: boolean;
  /** A campaign is open: buying is a loadout action (a turn); without one, the words go to the composer. */
  selectedSessionId?: string | null;
  onApplyLoadoutAction?: (request: RpgLoadoutActionRequest) => void;
  onSelectCommand: (command: string) => void;
}

function firstSelection(path: GrowthPath | undefined): GrowthSelection | undefined {
  if (!path) return undefined;
  for (const skill of path.skills) {
    const next = skill.ranks.find((rank) => rank.state === 'buy');
    if (next) return { kind: 'rank', skillId: skill.id, rank: next.rank };
  }
  const ability = path.abilities.find((row) => row.state === 'buy') ?? path.abilities[0];
  if (ability) return { kind: 'ability', abilityId: ability.id };
  const skill = path.skills[0];
  return skill ? { kind: 'rank', skillId: skill.id, rank: Math.min(5, skill.rank + 1) || 1 } : undefined;
}

/** One tree view (ability-trees.md, Q-45): each path's skills as chains of rank nodes, the abilities branching off
 * their ranks and off each other, every node owned, buyable or locked with what it needs; the points waiting and
 * each skill's practice; and, beside it, the selected node's effects, cost and Buy. The same tree may be shown as stars
 * instead (perks-and-styles.md, 6), with the same detail beside it. */
export function RpgGrowthTree({ disabled, onApplyLoadoutAction, onSelectCommand, selectedSessionId, tree }: RpgGrowthTreeProps) {
  const chosen = tree?.paths.find((path) => path.chosen) ?? tree?.paths[0];
  const [pathId, setPathId] = useState<string | undefined>(chosen?.id);
  const path = tree?.paths.find((row) => row.id === pathId) ?? chosen;
  const [selection, setSelection] = useState<GrowthSelection | undefined>(() => firstSelection(chosen));
  const [view, setView] = useState<GrowthViewKind>(rpgGrowthView);
  // The star under the pointer, which the detail shows until the pointer leaves it.
  const [pointed, setPointed] = useState<GrowthSelection | undefined>(undefined);
  const layout = useMemo(() => (path ? layoutPath(path) : undefined), [path]);

  if (!tree || !path || !layout) {
    return (
      <div className="rpg-growth rpg-growth-empty" role="status">
        <strong>No growth tree yet</strong>
        <span>Start or load a campaign to see the paths your hero can grow along.</span>
      </div>
    );
  }

  const act = (request: RpgLoadoutActionRequest, words: string) => {
    if (selectedSessionId && onApplyLoadoutAction) onApplyLoadoutAction(request);
    else onSelectCommand(words);
  };
  const grow = (choice: string, words: string) => act({ action: 'grow', choice }, words);
  const selectPath = (next: GrowthPath) => {
    setPathId(next.id);
    setSelection(firstSelection(next));
    setPointed(undefined);
  };

  const changeView = () => {
    const next = view === 'stars' ? 'list' : 'stars';
    setRpgGrowthView(next);
    setView(next);
    setPointed(undefined);
  };

  return (
    <div className="rpg-growth">
      <header className="rpg-growth-header">
        <div className="rpg-growth-title">
          <p className="eyebrow">{path.chosen ? 'Your path' : 'Another path'} · level {tree.level}</p>
          <h3>{path.name}</h3>
          {path.summary ? <span>{path.summary}</span> : null}
        </div>
        <p className={`rpg-growth-points${tree.points > 0 ? ' rpg-growth-points-waiting' : ''}`} role="status">
          <strong>{tree.points}</strong>{' '}
          <span>{tree.points === 1 ? 'point waiting' : 'points waiting'}</span>
        </p>
      </header>

      <div className="rpg-growth-paths" role="tablist" aria-label="Paths">
        {tree.paths.map((row) => (
          <button
            aria-selected={row.id === path.id}
            className={row.id === path.id ? 'active' : undefined}
            key={row.id}
            onClick={() => selectPath(row)}
            role="tab"
            type="button"
          >
            {row.name}
            {row.chosen ? <small>yours</small> : null}
          </button>
        ))}
      </div>

      <button className="rpg-secondary-button rpg-growth-view" onClick={changeView} type="button">
        {view === 'stars' ? 'Show as a list' : 'Show as stars'}
      </button>

      <div className="rpg-growth-body">
        {view === 'stars' ? (
          <RpgGrowthStars key={path.id} onPoint={setPointed} onSelect={setSelection} path={path} selection={selection} />
        ) : (
          <div className="rpg-growth-tree" role="group" aria-label={`${path.name} tree`}>
            {layout.loose.length ? (
              <section className="rpg-growth-skill rpg-growth-loose" aria-label={`${path.name} abilities`}>
                <p className="rpg-growth-skill-name">Path abilities <small>anyone on the path</small></p>
                <BranchList branches={layout.loose} selection={selection} onSelect={setSelection} />
              </section>
            ) : null}
            {path.skills.map((skill) => (
              <SkillChain
                branches={layout.bySkill.get(skill.id) ?? []}
                key={skill.id}
                onSelect={setSelection}
                selection={selection}
                skill={skill}
              />
            ))}
            <ul className="rpg-growth-legend" aria-label="Legend">
              <li><span className="rpg-growth-swatch rpg-growth-owned" /> owned</li>
              <li><span className="rpg-growth-swatch rpg-growth-buy" /> can buy now</li>
              <li><span className="rpg-growth-swatch rpg-growth-locked" /> locked</li>
              <li><span className="rpg-growth-swatch rpg-growth-closed" /> closed by another mastery</li>
              <li><span className="rpg-growth-augment-mark" aria-hidden="true">✱</span> needs an augment</li>
            </ul>
          </div>
        )}

        <RpgGrowthDetail
          disabled={disabled}
          onAct={act}
          onGrow={grow}
          onSelectCommand={onSelectCommand}
          path={path}
          selection={pointed ?? selection}
          tree={tree}
        />
      </div>

      <RpgGrowthServices disabled={disabled} onGrow={grow} tree={tree} />
    </div>
  );
}

function SkillChain({ branches, onSelect, selection, skill }: {
  branches: Array<{ rank: number; branch: GrowthBranch }>;
  onSelect: (selection: GrowthSelection) => void;
  selection: GrowthSelection | undefined;
  skill: GrowthSkill;
}) {
  return (
    <section className="rpg-growth-skill" aria-label={`${skill.name}, rank ${skill.rank}`}>
      <div className="rpg-growth-skill-head">
        <p className="rpg-growth-skill-name">
          {skill.name} {skill.role ? <small>{skill.role}</small> : null}
        </p>
        <ol className="rpg-growth-chain" aria-label={`${skill.name} ranks`}>
          {skill.ranks.map((rank) => {
            const selected = selection?.kind === 'rank' && selection.skillId === skill.id && selection.rank === rank.rank;
            return (
              <li key={rank.rank}>
                <button
                  aria-label={`${skill.name} rank ${rank.rank}: ${GROWTH_STATE_WORDS[rank.state]}${rank.effects ? `, ${rank.effects}` : ''}`}
                  aria-pressed={selected}
                  className={`rpg-growth-rank rpg-growth-${rank.state}`}
                  onClick={() => onSelect({ kind: 'rank', skillId: skill.id, rank: rank.rank })}
                  type="button"
                >
                  {rank.rank}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <RpgGrowthPractice skill={skill} />
      {skill.styles.length ? (
        <ul className="rpg-growth-styles" aria-label={`${skill.name} styles`}>
          {skill.styles.map((style) => (
            <li key={style.id}><strong>{style.name}</strong>{style.summary ? ` ${style.summary}` : ''}</li>
          ))}
        </ul>
      ) : null}
      {branches.length ? (
        <ul className="rpg-growth-branches">
          {branches.map(({ rank, branch }) => (
            <li className="rpg-growth-anchor" key={branch.ability.id}>
              <span className="rpg-growth-anchor-rank" aria-hidden="true">{rank}</span>
              <BranchList branches={[branch]} selection={selection} onSelect={onSelect} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function BranchList({ branches, onSelect, selection }: {
  branches: GrowthBranch[];
  onSelect: (selection: GrowthSelection) => void;
  selection: GrowthSelection | undefined;
}) {
  return (
    <ul className="rpg-growth-branch-list">
      {branches.map((branch) => (
        <li key={branch.ability.id}>
          <AbilityNode
            ability={branch.ability}
            onSelect={() => onSelect({ kind: 'ability', abilityId: branch.ability.id })}
            selected={selection?.kind === 'ability' && selection.abilityId === branch.ability.id}
          />
          {branch.children.length ? (
            <div className="rpg-growth-children">
              <BranchList branches={branch.children} selection={selection} onSelect={onSelect} />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function AbilityNode({ ability, onSelect, selected }: { ability: GrowthAbility; onSelect: () => void; selected: boolean }) {
  const meta = ability.state === 'owned'
    ? ability.hotbarSlot ? `Owned · hotbar ${ability.hotbarSlot}` : ability.perk ? 'Owned · works by itself' : 'Owned'
    : ability.state === 'buy'
      ? `Can buy · ${plural(ability.points, 'point')}`
      : ability.state === 'closed' ? 'Closed by another mastery' : needsLine(ability.needs);
  return (
    <button
      aria-label={abilityLabel(ability)}
      aria-pressed={selected}
      className={`rpg-growth-ability rpg-growth-${ability.state}${ability.capstone || ability.mastery ? ' rpg-growth-capstone' : ''}`}
      onClick={onSelect}
      type="button"
    >
      <span className="rpg-growth-ability-icon" aria-hidden="true">{ability.icon}</span>
      <span className="rpg-growth-ability-copy">
        <strong>
          {ability.name}
          {ability.augment ? <span className="rpg-growth-augment-mark" title={`Needs ${ability.augmentName ?? 'an augment'}`}> ✱</span> : null}
        </strong>
        <small>{meta}</small>
      </span>
    </button>
  );
}
