import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, type ReactNode } from 'react';
import { api } from './api/gateway';
import type { components } from './api/generated';
import { LORE_READS_KEY, RpgLinkedText, useRpgLoreLinks } from './rpgLoreLinks';
import { RpgToldName } from './RpgIntrigueCards';
import { useRpgItemDescription } from './useRpgItemDescription';
import './RpgLoreEntryPanel.css';

type LoreEntry = components['schemas']['RpgLoreEntryView'];
type WithYou = components['schemas']['RpgLoreWithYou'];


const LORE_LABELS: Record<string, string> = {
  role: 'Role', description: 'About', appearance: 'Appearance', background: 'Background', region_name: 'Region',
  kind: 'Kind', objective: 'Objective', type: 'Type', rarity: 'Rarity', threat: 'Threat', habitat: 'Habitat',
};
const REGARD: Record<string, string> = { friendly: 'Friendly towards you', neutral: 'Neither warm nor cold to you', wary: 'Wary of you' };
const PROMISE: Record<string, string> = { open: 'promise still open', kept: 'promise kept', broken: 'promise broken' };
const QUEST_STATUS: Record<string, string> = {
  active: 'under way', available: 'on offer', inactive: 'set aside', awaiting_chapter: 'waiting', completed: 'done',
  complete: 'done', failed: 'failed', abandoned: 'abandoned', expired: 'expired',
};

/** A person and the hero (the lore view's ``with_you``): how they take the hero, what they remember, the dealings. */
function WithYouSection({ name, withYou }: { name: string; withYou: WithYou }) {
  return (
    <section className="rpg-lore-entry-with-you" aria-label={`You and ${name}`}>
      <h4>You and {name}</h4>
      <p className="rpg-lore-entry-regard" data-regard={withYou.regard}>
        {REGARD[withYou.regard] ?? withYou.regard}
        {' · '}
        {withYou.knows_your_name ? 'knows your name' : 'does not know your name'}
        {withYou.grieving ? ' · grieving' : ''}
      </p>
      <RpgToldName name={name} told={withYou.told_name} />
      {withYou.family ? <p className="rpg-lore-entry-family">{withYou.family.charAt(0).toUpperCase() + withYou.family.slice(1)}</p> : null}
      {withYou.kin?.length ? <p className="rpg-lore-entry-kin"><strong>Family</strong> {withYou.kin.join('; ')}</p> : null}
      {withYou.sells.length ? <p><strong>Sells</strong> {withYou.sells.join(', ')}</p> : null}
      {withYou.quests.length ? (
        <ul aria-label={`Quests from ${name}`}>
          {withYou.quests.map((quest) => (
            <li key={quest.title}>{quest.title} <small>({QUEST_STATUS[quest.status] ?? quest.status})</small></li>
          ))}
        </ul>
      ) : null}
      {withYou.remembers.length ? (
        <details>
          <summary>What {name} remembers of you</summary>
          <ul>
            {withYou.remembers.map((memory, index) => (
              <li key={`${memory.day}:${index}`}>
                <span className="rpg-lore-entry-day">Day {memory.day}</span> {memory.text}
                {memory.promise ? ` (${PROMISE[memory.promise] ?? memory.promise})` : ''}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {withYou.dealings.length ? (
        <details>
          <summary>Your dealings</summary>
          <ul>{withYou.dealings.map((line, index) => <li key={`${index}:${line}`}>{line}</li>)}</ul>
        </details>
      ) : null}
    </section>
  );
}

/** What the hero knows of a person's life and ties (npc-lives.md 8, social-life.md 8), each with how they know. */
function KnownSection({ title, lines }: { title: string; lines: [ReactNode, string][] }) {
  return lines.length ? (
    <section className="rpg-lore-entry-known" aria-label={title}>
      <h4>{title}</h4>
      <ul>{lines.map(([line, how], index) => <li key={index}>{line} <small>({how})</small></li>)}</ul>
    </section>
  ) : null;
}

const KNOWN_AS: Record<string, string> = { visited: 'You have been here.', met: 'You have met them.', heard_of: 'You have heard of it.' };

interface RpgLoreEntryPanelProps {
  /** What the player can do with it (talk to a person who is here), under its name. */
  actions?: ReactNode;
  /** Where Back goes, in words ("People"). */
  backTo: string;
  /** Their picture, for a person whose looks are known. */
  badge?: ReactNode;
  onBack: () => void;
}

/**
 * The entry a lore link opened (evolution roadmap EV-12), in the World panel: its public lore, what the hero has
 * learned of it, and links onward (its lore's names). Reading it changes nothing in the campaign; it is read again
 * after a turn, since the panel stays open while play goes on.
 */
export function RpgLoreEntryPanel({ actions, backTo, badge, onBack }: RpgLoreEntryPanelProps) {
  const links = useRpgLoreLinks();
  const heading = useRef<HTMLHeadingElement | null>(null);
  const entryId = links?.openEntryId ?? '';
  const sessionId = links?.sessionId ?? '';
  const read = useQuery({
    queryKey: [...LORE_READS_KEY, sessionId, 'entry', entryId],
    queryFn: async () => {
      const { data, error } = await api.GET('/api/rpg/sessions/{session_id}/lore/entries/{entry_id}', {
        params: { path: { session_id: sessionId, entry_id: entryId } },
      });
      if (error || !data?.entry) throw new Error('rpg_lore_entry_not_read');
      return data.entry as LoreEntry;
    },
    enabled: Boolean(entryId && sessionId),
    retry: false,
  });
  const entry = read.data;
  const failed = read.isError && !entry;

  // When it opens, never when a turn's new reading of it arrives: the player may be typing.
  const opened = Boolean(entry);
  useEffect(() => {
    if (opened) heading.current?.focus();
  }, [entryId, opened]);

  // A thing that came with no description of its own: the one written once for its world (Q-129).
  const written = useRpgItemDescription(sessionId, entryId, entry?.family === 'item' && !entry.lore.description);
  if (!links || !entryId) return null;
  const learned = entry?.learned;
  return (
    <section className="rpg-lore-entry" aria-labelledby="rpg-lore-entry-name">
      <button aria-label={`Back to ${backTo}`} className="rpg-lore-entry-back" onClick={onBack} type="button">
        <span aria-hidden="true">‹</span> {backTo}
      </button>
      <div className="rpg-lore-entry-head">
        {badge}
        <h3 id="rpg-lore-entry-name" ref={heading} tabIndex={-1}>{entry?.name ?? (failed ? 'Not known' : 'Opening…')}</h3>
      </div>
      {actions}
      {failed ? <p>There is nothing to tell of this yet.</p> : null}
      {entry ? (
        <>
          <dl className="rpg-lore-entry-lore">
            {written.description || written.pending ? (
              <div className="rpg-lore-entry-written">
                <dt>{LORE_LABELS.description ?? 'Description'}</dt>
                <dd>{written.description || <span role="status">Writing a description…</span>}</dd>
              </div>
            ) : null}
            {Object.entries(entry.lore).map(([key, value]) => (
              <div key={key}>
                <dt>{LORE_LABELS[key] ?? key}</dt>
                <dd><RpgLinkedText text={value} /></dd>
              </div>
            ))}
          </dl>
          {entry.with_you ? <WithYouSection name={entry.name} withYou={entry.with_you} /> : null}
          <KnownSection title="Since you met" lines={(entry.since_you_met ?? []).map((row) => [`Day ${row.day}: ${row.text}`, row.how])} />
          <KnownSection title="Who they know" lines={(entry.who_they_know ?? []).map((row) => [`${row.name}: ${row.how}`, row.known])} />
          {learned && (learned.known_as || learned.told.length || learned.facts.length) ? (
            <section className="rpg-lore-entry-learned" aria-label="What you have learned">
              <h4>What you have learned</h4>
              {learned.known_as ? <p>{KNOWN_AS[learned.known_as] ?? learned.known_as}</p> : null}
              {[...learned.told, ...learned.facts].length ? (
                <ul>{[...learned.told, ...learned.facts].map((line) => <li key={line}><RpgLinkedText text={line} /></li>)}</ul>
              ) : null}
            </section>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
