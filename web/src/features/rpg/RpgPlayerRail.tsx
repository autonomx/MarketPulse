import { useState } from 'react';
import { PersonBadge } from './figures/PersonBadge';
import { RpgAnimalCard } from './RpgAnimalCard';
import { RpgAroundYou } from './RpgAroundYou';
import { RpgCountedValue } from './RpgCountedValue';
import type { RpgListenTarget, RpgTalkThread } from './api/rpgTalkClient';
import type { RpgJoinedChatter } from './useRpgAddressee';
import type { RpgChatterScene } from './useRpgChatter';
import { QuestProgress } from './RpgQuestLog';
import { RpgHeldAbilities } from './RpgHeldAbilities';
import { RpgHeroPortrait } from './RpgHeroPortrait';
import { RpgHeldMember, RpgIntrigueGoals, RpgIntrigueStatus } from './RpgIntrigueCards';
import { RpgSurvivalCard, survivalIsPressing } from './RpgSurvivalCard';
import type { RpgLoadoutActionRequest } from './api/rpgSessionClient';
import type { RpgConditionPreview, RpgHeroSummaryPreview, RpgPartyMemberPreview, RpgQuestPreview, RpgStatPreview, RpgSurvivalPreview } from './rpgUiTypes';
import './RpgVisualAssets.css';
import './RpgPlayerRail.css';

interface RpgPlayerRailProps {
  activeQuests: RpgQuestPreview[];
  className?: string;
  heroStats: RpgStatPreview[];
  heroSummary: RpgHeroSummaryPreview;
  /** Opens the character's growth tree, where the points waiting are spent. */
  onOpenLevelChoice?: () => void;
  onOpenQuests?: () => void;
  /** Sends a structured action (a member's path pick, party.md, 5) as its turn. */
  onApplyLoadoutAction?: (request: RpgLoadoutActionRequest) => void;
  onSelectCommand?: (command: string) => void;
  /** Plays a button's reading as a turn; absent while one runs. */
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  partyMembers: RpgPartyMemberPreview[];
  /** The live campaign, for the "Around you" strip (ambient-talk.md, 5); none for a preview. */
  sessionId?: string;
  /** Where the hero is and whether a turn is on, for the people talking in passing (npc-chatter.md). */
  scene?: RpgChatterScene;
  onJoinTalk?: (thread: RpgTalkThread, addressee: string) => void;
  onJoinChatter?: (addressee: string, chatter: RpgJoinedChatter) => void;
  onPlayTalk?: (thread: RpgTalkThread) => void;
  /** Listen closer to two people's plan (undertakings.md, 8): a turn. */
  onListenTalk?: (target: RpgListenTarget) => Promise<string>;
  survival: RpgSurvivalPreview;
}

// Not named beside the story: ended, set aside by the player (Q-19), or not yet offered.
const offTheGoalLine = ['completed', 'failed', 'abandoned', 'expired', 'inactive', 'held'];

/** The quests to name beside the story: every one under way, else the first still open. */
export function currentGoals(quests: RpgQuestPreview[]): RpgQuestPreview[] {
  const open = quests.filter((quest) => !quest.archived && !offTheGoalLine.includes(quest.status?.toLowerCase() ?? ''));
  const underWay = open.filter((quest) => quest.status?.toLowerCase() === 'active');
  return underWay.length ? underWay : open.slice(0, 1);
}

/** What hurts or ails someone, a grave illness first and said plainly (disease-and-medicine.md, 9). */
function Conditions({ of, rows }: { of: string; rows?: RpgConditionPreview[] }) {
  if (!rows?.length) return null;
  const says = (row: RpgConditionPreview) => Boolean(row.grave) && /gravely ill/i.test(row.label);
  const grave = rows.some((row) => row.grave) && !rows.some(says); // said once: the label may say it itself
  return (
    <span className="rpg-conditions" role="group" aria-label={`What ails ${of}`}>
      {grave ? <strong className="rpg-conditions-grave">Gravely ill</strong> : null}
      {rows.map((row, index) => (says(row)
        ? <strong className="rpg-conditions-grave" key={`${index}-${row.label}`}>{row.label}</strong>
        : <span key={`${index}-${row.label}`}>{row.label}</span>))}
    </span>
  );
}

/** The hero at a glance: how they stand, what they are after, and what needs attention now. The rest is on the bar. */
export function RpgPlayerRail({
  activeQuests,
  className,
  heroStats,
  heroSummary,
  onOpenLevelChoice,
  onOpenQuests,
  onApplyLoadoutAction,
  onCardAction,
  onSelectCommand,
  partyMembers,
  scene,
  sessionId,
  onJoinTalk,
  onJoinChatter,
  onPlayTalk,
  onListenTalk,
  survival,
}: RpgPlayerRailProps) {
  const railClassName = className ? `rpg-left-rail ${className}` : 'rpg-left-rail';
  const goals = currentGoals(activeQuests);

  return (
    <aside className={railClassName} aria-label="Player, party, and quests" id="rpg-hero-column">
      <section className="rpg-card rpg-hero-card" aria-label="Your hero">
        <div className="rpg-hero-summary">
          <RpgHeroPortrait hero={heroSummary} sessionId={sessionId} />
          <div>
            <h3>{heroSummary.name}</h3>
            <p>{heroSummary.subtitle}</p>
          </div>
        </div>
        <RpgIntrigueStatus intrigue={heroSummary.intrigue} />
        <div className="rpg-stat-stack">
          {heroStats.map((stat) => (
            <div className="rpg-stat-row" key={stat.label}>
              <span>{stat.label}</span>
              <RpgCountedValue value={stat.value} />
              <span className={`rpg-meter rpg-meter-${stat.tone}`} role="img" aria-label={`${stat.label} ${stat.value}`}>
                <span style={{ width: `${stat.percent}%` }} />
              </span>
            </div>
          ))}
          <div className="rpg-stat-row rpg-stat-row-xp">
            <span>XP</span>
            <RpgCountedValue value={heroSummary.xpLabel} />
            <span className="rpg-meter rpg-meter-xp" role="img" aria-label={`XP ${heroSummary.xpLabel}`}>
              <span style={{ width: `${heroSummary.xpPercent}%` }} />
            </span>
          </div>
        </div>
        <Conditions of={heroSummary.name} rows={heroSummary.conditions} />
        <p className="rpg-hero-coin"><span>Purse</span> <RpgCountedValue value={heroSummary.gold} /></p>
        {heroSummary.load ? (
          <p className="rpg-hero-coin" title="Trade goods carried, in bulk: a pack animal or a cart carries more">
            <span>Load</span> <strong>{heroSummary.load}</strong>
          </p>
        ) : null}
        <RpgHeldAbilities abilities={survival.held ?? []} onApplyLoadoutAction={onApplyLoadoutAction} />
        {heroSummary.pointsWaiting > 0 ? (
          <button className="rpg-level-choice-button" disabled={!onOpenLevelChoice} onClick={onOpenLevelChoice} type="button">
            {heroSummary.pointsWaiting === 1 ? '1 point to spend' : `${heroSummary.pointsWaiting} points to spend`}
          </button>
        ) : null}
      </section>

      {sessionId ? (
        <RpgAroundYou onCardAction={onCardAction} onJoin={onJoinTalk} onJoinChatter={onJoinChatter} onListen={onListenTalk}
          onPlay={onPlayTalk} onSelectCommand={onSelectCommand} scene={scene} sessionId={sessionId} />
      ) : null}

      {survivalIsPressing(survival) ? <RpgSurvivalCard onSelectCommand={onSelectCommand} survival={survival} /> : null}

      {goals.length ? <GoalList goals={goals} onOpenQuests={onOpenQuests} /> : null}
      <RpgIntrigueGoals intrigue={heroSummary.intrigue} />

      {partyMembers.length || heroSummary.animal ? (
        <section className="rpg-card rpg-party-card" aria-label="Party members">
          <p className="eyebrow">Party</p>
          <div className="rpg-list-stack">
            {partyMembers.map((member) => (
              <article className="rpg-party-line" key={member.name}>
                <strong>{member.look ? <PersonBadge look={member.look} seed={member.npcId ?? member.name} /> : null}{member.name}</strong>
                <span>{member.hp}</span>
                {member.bond ? <span className="rpg-party-bond"><RpgCountedValue as="span" value={member.bond} /></span> : null}
                {member.romance ? <span className="rpg-party-romance">{member.romance}</span> : null}
                {member.down ? <span className="rpg-party-down">Unconscious</span> : null}
                {member.body ? <span className="rpg-party-body">{member.body}</span> : null}
                {member.npcId ? <RpgHeldMember captive={heroSummary.intrigue?.captives?.find((row) => row.npcId === member.npcId)} /> : null}
                <Conditions of={member.name} rows={member.conditions} />
                {member.waiting ? <span className="rpg-party-waiting">Waiting at {member.waiting}</span> : null}
                {member.gear?.map((worn) => (
                  <span className="rpg-party-gear" key={worn.slot}>
                    {worn.name}{worn.lent ? ' (yours)' : ''}
                    {worn.lent && member.npcId && onApplyLoadoutAction ? (
                      <button
                        className="rpg-secondary-button"
                        onClick={() => onApplyLoadoutAction({ action: 'take_back', item_name: worn.name, target: member.npcId })}
                        type="button"
                      >
                        Take back
                      </button>
                    ) : null}
                  </span>
                ))}
                {member.powers?.map((power) => (
                  <span className="rpg-party-power" key={power.id} title={power.lines.join(' ')}>
                    {power.name}{power.usedToday ? ' (spent until dawn)' : ''}
                  </span>
                ))}
                {member.learn && member.npcId && onApplyLoadoutAction ? (
                  <PathPicks member={member} npcId={member.npcId} onApply={onApplyLoadoutAction} />
                ) : null}
                {member.wage ? <span className="rpg-party-wage" aria-label={`Hireling, paid ${member.wage}`}>Hireling · {member.wage}</span> : null}
                {member.offer ? (
                  <button
                    className="rpg-secondary-button rpg-party-offer"
                    disabled={!onSelectCommand}
                    onClick={() => onSelectCommand?.(`I ask ${member.name} to join my party.`)}
                    type="button"
                  >
                    Keep {member.name} on, unpaid
                  </button>
                ) : null}
              </article>
            ))}
            {heroSummary.animal ? (
              <RpgAnimalCard animal={heroSummary.animal} onCardAction={onCardAction} onSelectCommand={onSelectCommand} />
            ) : null}
          </div>
        </section>
      ) : null}
    </aside>
  );
}

/**
 * The goals beside the story, one row a quest under way. A row opens in place to show the quest whole: who gave it,
 * where it leads, how far along it is, what it promises; its actions stay in the quest log, one click away.
 */
function GoalList({ goals, onOpenQuests }: { goals: RpgQuestPreview[]; onOpenQuests?: () => void }) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  return (
    <section className="rpg-card rpg-goal-card" aria-label={goals.length > 1 ? 'Current goals' : 'Current goal'}>
      <p className="eyebrow">{goals.length > 1 ? `Goals · ${goals.length}` : 'Goal'}</p>
      <ul className="rpg-goal-list">
        {goals.map((goal, index) => {
          const key = goal.id ?? `${index}:${goal.title}`;
          const open = openKey === key;
          const detailsId = `rpg-goal-details-${index}`;
          return (
            <li className="rpg-goal-item" data-open={open || undefined} key={key}>
              <button
                aria-controls={detailsId}
                aria-expanded={open}
                className="rpg-goal-button"
                onClick={() => setOpenKey(open ? null : key)}
                type="button"
              >
                <strong>{goal.title}</strong>
                {goal.detail ? <span>{goal.detail}</span> : null}
              </button>
              {open ? (
                <div className="rpg-goal-details" id={detailsId}>
                  {goal.giver ? <p>From <strong>{goal.giver}</strong></p> : null}
                  {goal.places?.length ? <p>{goal.places.join(' · ')}</p> : null}
                  <QuestProgress quest={goal} />
                  {goal.rewards?.length ? <p><span className="rpg-goal-label">Reward</span> {goal.rewards.join(', ')}</p> : null}
                  {onOpenQuests ? (
                    <button className="rpg-goal-open-log" onClick={onOpenQuests} type="button">Open in quest log</button>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const PICKS: Array<{ pick: string; label: string }> = [
  { pick: 'hit', label: '+1 to hit' },
  { pick: 'health', label: '+2 health' },
  { pick: 'let', label: 'Let them choose' },
];

/** A member's waiting path pick (party.md, 5): the player picks on the card, or lets them choose from now on. */
function PathPicks({ member, npcId, onApply }: {
  member: RpgPartyMemberPreview;
  npcId: string;
  onApply: (request: RpgLoadoutActionRequest) => void;
}) {
  return (
    <span className="rpg-party-learn" role="group" aria-label={`${member.name} has something to learn`}>
      <span>Something to learn{member.learn && member.learn > 1 ? ` (${member.learn})` : ''}</span>
      {PICKS.map(({ pick, label }) => (
        <button
          className="rpg-secondary-button"
          key={pick}
          onClick={() => onApply({ action: 'grow', choice: `member:${npcId}:${pick}`, ability_name: pick === 'let' ? `I let ${member.name} choose what to learn` : `${member.name} learns ${label}` })}
          type="button"
        >
          {label}
        </button>
      ))}
      {member.canLearn?.map((power) => (
        <button
          className="rpg-secondary-button"
          key={power.id}
          onClick={() => onApply({ action: 'grow', choice: `member:${npcId}:power:${power.id}`, ability_name: `${member.name} learns ${power.name}` })}
          title={power.lines.join(' ')}
          type="button"
        >
          {power.name}
        </button>
      ))}
    </span>
  );
}
