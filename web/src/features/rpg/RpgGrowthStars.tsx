import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { GrowthSelection } from './RpgGrowthDetail';
import { RpgGrowthPractice } from './RpgGrowthPractice';
import { abilityLabel, GROWTH_STATE_WORDS, type GrowthNodeState, type GrowthPath } from './rpgGrowthModel';
import { constellations, hasKept, kept, starPoints, twoLines, type Constellation, type StarFilter } from './rpgStarLayout';
import './RpgGrowthStars.css';

const FILTERS: Array<{ id: StarFilter; label: string; none: string }> = [
  { id: 'all', label: 'All', none: 'Nothing on this path yet.' },
  { id: 'owned', label: 'What I have', none: 'You have nothing on this path yet.' },
  { id: 'buy', label: 'What I can buy now', none: 'Nothing on this path can be bought now.' },
];

const MASTERY = starPoints(8, 19, 12);
const ABILITY = starPoints(4, 17, 8);

export interface RpgGrowthStarsProps {
  path: GrowthPath;
  selection: GrowthSelection | undefined;
  onSelect: (selection: GrowthSelection) => void;
  /** The star under the pointer or the focus: the detail shows it until the pointer leaves. */
  onPoint: (selection: GrowthSelection | undefined) => void;
}

/** The path's tree as constellations (perks-and-styles.md, 6): the same nodes, states and needs as the list, one
 * constellation for each skill. It works nothing out: `rpgStarLayout.ts` places what the server sent. */
export function RpgGrowthStars({ onPoint, onSelect, path, selection }: RpgGrowthStarsProps) {
  const [filter, setFilter] = useState<StarFilter>('all');
  const sky = useMemo(() => constellations(path), [path]);
  const shown = sky.filter((stars) => hasKept(filter, stars));
  return (
    <div className="rpg-stars" role="group" aria-label={`${path.name} stars`}>
      <div className="rpg-stars-filter" role="group" aria-label="Show">
        {FILTERS.map((row) => (
          <button aria-pressed={filter === row.id} key={row.id} onClick={() => setFilter(row.id)} type="button">{row.label}</button>
        ))}
      </div>
      {shown.length ? (
        <div className="rpg-stars-sky">
          {shown.map((stars) => (
            <StarMap filter={filter} key={stars.id} onPoint={onPoint} onSelect={onSelect} selection={selection} stars={stars} />
          ))}
        </div>
      ) : <p className="rpg-stars-none" role="status">{FILTERS.find((row) => row.id === filter)?.none}</p>}
      <ul className="rpg-growth-legend" aria-label="Legend">
        {(['owned', 'buy', 'locked', 'closed'] as const).map((state) => (
          <li key={state}>
            <svg aria-hidden="true" className="rpg-stars-key" viewBox="-22 -22 44 44"><StarShape state={state} points={ABILITY} /></svg>
            {{ owned: 'owned', buy: 'can buy now', locked: 'locked', closed: 'closed by another mastery' }[state]}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StarMap({ filter, onPoint, onSelect, selection, stars }: {
  filter: StarFilter;
  onPoint: RpgGrowthStarsProps['onPoint'];
  onSelect: RpgGrowthStarsProps['onSelect'];
  selection: GrowthSelection | undefined;
  stars: Constellation;
}) {
  const { skill } = stars;
  return (
    <section className="rpg-stars-map" aria-label={skill ? `${skill.name}, rank ${skill.rank}` : stars.name}>
      <p className="rpg-growth-skill-name">{stars.name} <small>{skill ? skill.role : 'anyone on the path'}</small></p>
      <svg
        aria-label={`${stars.name} constellation`}
        role="group"
        style={{ maxWidth: `${stars.width}px` }}
        viewBox={`0 0 ${stars.width} ${stars.height}`}
      >
        {stars.lines.map((line) => (
          <line className={line.lit ? 'rpg-star-line rpg-star-line-lit' : 'rpg-star-line'} key={line.key} x1={line.from.x} x2={line.to.x} y1={line.from.y} y2={line.to.y} />
        ))}
        {stars.titles.map(({ style, x, y }) => (
          <text className="rpg-star-arm" key={style.id} textAnchor="middle" x={x} y={y}>
            {style.name}
            {style.summary ? <title>{style.summary}</title> : null}
          </text>
        ))}
        {stars.ranks.map(({ rank, x, y }) => {
          const node: GrowthSelection = { kind: 'rank', skillId: skill?.id ?? '', rank: rank.rank };
          return (
            <Star
              key={`rank-${rank.rank}`}
              label={`${stars.name} rank ${rank.rank}: ${GROWTH_STATE_WORDS[rank.state]}${rank.effects ? `, ${rank.effects}` : ''}`}
              node={node}
              off={!kept(filter, rank.state)}
              onPoint={onPoint}
              onSelect={onSelect}
              selected={selection?.kind === 'rank' && selection.skillId === skill?.id && selection.rank === rank.rank}
              state={rank.state}
              x={x}
              y={y}
            >
              <text className="rpg-star-rank" dy="0.35em" textAnchor="middle">{rank.rank}</text>
            </Star>
          );
        })}
        {stars.abilities.map(({ ability, x, y }) => (
          <Star
            key={ability.id}
            label={abilityLabel(ability)}
            node={{ kind: 'ability', abilityId: ability.id }}
            off={!kept(filter, ability.state)}
            onPoint={onPoint}
            onSelect={onSelect}
            points={ability.mastery || ability.capstone ? MASTERY : ABILITY}
            selected={selection?.kind === 'ability' && selection.abilityId === ability.id}
            state={ability.state}
            x={x}
            y={y}
          >
            <text className="rpg-star-name" textAnchor="middle" y={33}>
              {twoLines(ability.name).map((line, index) => <tspan dy={index ? 11 : 0} key={line} x={0}>{line}</tspan>)}
            </text>
          </Star>
        ))}
      </svg>
      {skill ? <RpgGrowthPractice skill={skill} /> : null}
    </section>
  );
}

/** A star's own shape: a bright disc for a rank, a pointed star for an ability. What it is is told by its shape too,
 * never by colour alone: filled when owned, a ring around one that can be bought, a dashed edge when locked, a cross
 * when closed. */
function StarShape({ points, state }: { points?: string; state: GrowthNodeState }) {
  return (
    <g className={`rpg-star-${state}`}>
      {state === 'buy' ? <circle className="rpg-star-ring" r={points ? 21 : 19} /> : null}
      {points ? <polygon className="rpg-star-body" points={points} /> : <circle className="rpg-star-body" r={14} />}
      {state === 'closed' ? <path className="rpg-star-cross" d="M-11,-11 L11,11 M11,-11 L-11,11" /> : null}
    </g>
  );
}

function Star({ children, label, node, off, onPoint, onSelect, points, selected, state, x, y }: {
  children: ReactNode;
  label: string;
  node: GrowthSelection;
  /** Left out by the filter: it stays as a faint mark that keeps the constellation's shape, and can't be reached. */
  off: boolean;
  onPoint: RpgGrowthStarsProps['onPoint'];
  onSelect: RpgGrowthStarsProps['onSelect'];
  points?: string;
  selected: boolean;
  state: GrowthNodeState;
  x: number;
  y: number;
}) {
  const at = `translate(${x} ${y})`;
  if (off) return <g aria-hidden="true" className="rpg-star rpg-star-off" transform={at}><circle r={3} /></g>;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onSelect(node);
  };
  return (
    <g
      aria-label={label}
      aria-pressed={selected}
      className={`rpg-star${selected ? ' rpg-star-selected' : ''}`}
      onBlur={() => onPoint(undefined)}
      onClick={() => onSelect(node)}
      onFocus={() => onPoint(node)}
      onKeyDown={onKeyDown}
      onMouseEnter={() => onPoint(node)}
      onMouseLeave={() => onPoint(undefined)}
      role="button"
      tabIndex={0}
      transform={at}
    >
      <circle className="rpg-star-target" r={24} />
      <StarShape points={points} state={state} />
      {children}
    </g>
  );
}
