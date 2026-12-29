import { firstArray, firstString, recordValue } from './rpgUiRecords';
import type { RpgQuestActionHandler } from './RpgQuestLog';
import type { RpgSession } from './rpgUiTypes';
import './RpgBrokerCards.css';

/** A listing on a broker's board, as last seen. */
export interface RpgBrokerJob {
  id: string;
  title: string;
  notice?: string;
  /** What it pays, and the broker's cut. */
  pay?: string;
  /** What scouting would learn, for a member holding the broker's intel perk. */
  intel?: string;
  grade: string;
  taken: boolean;
}

/** A job the hero holds through a broker. */
export interface RpgBrokerHeld {
  id: string;
  title: string;
  reportable: boolean;
  owed: boolean;
}

/** What can be asked of a broker now: a turn the card plays. */
export interface RpgBrokerAsk {
  request: string;
  label: string;
  command: string;
  card: Record<string, unknown>;
}

/** A broker of paid work the hero knows (docs/rpg/design/guilds-and-fixers.md, 17), in its world's own words. */
export interface RpgBrokerCard {
  id: string;
  name: string;
  words: Record<string, string>;
  here: boolean;
  member: boolean;
  grade?: string;
  standing?: string;
  promotion?: string;
  jobs: RpgBrokerJob[];
  previews: string[];
  held: RpgBrokerHeld[];
  requests: RpgBrokerAsk[];
}

function words(value: unknown): Record<string, string> {
  const row = recordValue(value) ?? {};
  return Object.fromEntries(Object.entries(row).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

/** The player view's ``brokers``: each broker the hero knows, its board and what can be asked of it. */
export function buildBrokerCards(session: RpgSession | undefined): RpgBrokerCard[] {
  if (!session) return [];
  return firstArray((session as Record<string, unknown>).brokers).flatMap((row) => {
    const card = recordValue(row);
    const id = firstString(card?.id);
    if (!card || !id) return [];
    const board = recordValue(card.board);
    return [{
      id,
      name: firstString(card.name) ?? 'A broker',
      words: words(card.words),
      here: card.here === true,
      member: card.member === true,
      grade: firstString(card.grade),
      standing: firstString(card.standing),
      promotion: firstString(card.promotion),
      jobs: firstArray(board?.jobs).flatMap((item) => {
        const job = recordValue(item);
        const jobId = firstString(job?.job_id);
        return job && jobId ? [{
          id: jobId, title: firstString(job.title) ?? 'A job', notice: firstString(job.notice), pay: firstString(job.pay), intel: firstString(job.intel),
          grade: firstString(job.label, job.grade) ?? '', taken: Boolean(firstString(job.taken)),
        }] : [];
      }),
      previews: firstArray(board?.previews).flatMap((item) => {
        const title = firstString(recordValue(item)?.title);
        return title ? [title] : [];
      }),
      held: firstArray(card.held).flatMap((item) => {
        const held = recordValue(item);
        const heldId = firstString(held?.job_id);
        return held && heldId ? [{
          id: heldId, title: firstString(held.title) ?? 'A job', reportable: held.reportable === true, owed: held.owed === true,
        }] : [];
      }),
      requests: firstArray(card.requests).flatMap((item) => {
        const request = recordValue(item);
        const action = recordValue(request?.card);
        const label = firstString(request?.label);
        const command = firstString(request?.command);
        return request && action && label && command
          ? [{ request: firstString(request.request) ?? '', label, command, card: action }] : [];
      }),
    }];
  });
}

interface RpgBrokerCardsProps {
  cards: RpgBrokerCard[];
  /** Plays a request as a turn, as the quest log's actions are. */
  onRequest?: RpgQuestActionHandler;
}

/** A request's name on its card, which already says whose it is: "Look at the gig list of the fixer" is "Look at the
 * gig list". What is left out stays in the button's accessible name. */
export function askOnCard(label: string, name: string): string {
  if (!label.endsWith(` ${name}`)) return label;
  return label.slice(0, -name.length - 1).replace(/ (?:of|with|to|at|from|for|by)$/, '') || label;
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The request about one of the card's jobs: ``broker:take:<the job's id>``. */
function askAbout(card: RpgBrokerCard, request: string, jobId: string): RpgBrokerAsk | undefined {
  return card.requests.find((ask) => ask.request === request && ask.card.target_id === `broker:${request}:${jobId}`);
}

function Ask({ ask, children, main, onRequest }: {
  ask: RpgBrokerAsk | undefined; children: string; main?: boolean; onRequest?: RpgQuestActionHandler;
}) {
  if (!ask || !onRequest) return null;
  return (
    <button aria-label={ask.label} className="rpg-quest-action" data-main={main || undefined}
      onClick={() => onRequest(ask.command, ask.card)} type="button">{children}</button>
  );
}

/** The brokers' cards above the quest log: standing told in words, the board as last seen with each job's own button,
 * the jobs held, and what else to ask. */
export function RpgBrokerCards({ cards, onRequest }: RpgBrokerCardsProps) {
  if (!cards.length) return null;
  return (
    <section className="rpg-broker-cards" aria-label="Work for hire">
      <h4 className="rpg-quest-section">Work for hire</h4>
      {cards.map((card) => <BrokerCard card={card} key={card.id} onRequest={onRequest} />)}
    </section>
  );
}

function BrokerCard({ card, onRequest }: { card: RpgBrokerCard; onRequest?: RpgQuestActionHandler }) {
  const word = (key: string, fallback: string) => card.words[key] || fallback;
  const byJob = new Set<RpgBrokerAsk | undefined>([
    ...card.jobs.map((job) => askAbout(card, 'take', job.id)),
    ...card.held.flatMap((job) => [askAbout(card, 'report', job.id), askAbout(card, 'collect', job.id)]),
  ]);
  const rest = card.requests.filter((ask) => !byJob.has(ask));
  return (
    <article className="rpg-broker-card rpg-quest-card" data-tone={card.here ? 'offer' : 'muted'} aria-label={card.name}>
      <header className="rpg-quest-card-head">
        <h3>{capital(card.name)}</h3>
        {card.here ? <span className="rpg-quest-status" data-tone="offer">Here</span> : null}
      </header>
      {card.member ? (
        <p>
          {word('grade', 'Grade')}: <strong>{card.grade}</strong>
          {card.standing ? <span className="rpg-broker-card-standing"> ({card.standing})</span> : null}
        </p>
      ) : <p className="rpg-broker-card-standing">Not {word('member', 'a member')}.</p>}
      {card.promotion ? <p className="rpg-broker-card-promotion">Promotion: {card.promotion}</p> : null}
      {card.held.length ? (
        <ul className="rpg-broker-card-jobs" aria-label="Held">
          {card.held.map((job) => (
            <li key={job.id}>
              <div className="rpg-broker-card-job">
                <strong>{job.title}</strong>
                {job.reportable ? <span className="rpg-broker-card-grade">ready to {word('report', 'report')}</span> : null}
                {job.owed ? <span className="rpg-broker-card-grade">payment owed</span> : null}
              </div>
              <Ask ask={askAbout(card, 'report', job.id)} main onRequest={onRequest}>{capital(word('report', 'report'))}</Ask>
              <Ask ask={askAbout(card, 'collect', job.id)} main onRequest={onRequest}>Collect</Ask>
            </li>
          ))}
        </ul>
      ) : null}
      {card.jobs.length ? (
        <ul className="rpg-broker-card-jobs" aria-label={word('board', 'board')}>
          {card.jobs.map((job) => (
            <li key={job.id} data-taken={job.taken || undefined}>
              <div className="rpg-broker-card-job">
                <strong>{job.title}</strong>
                {job.grade ? <span className="rpg-broker-card-grade">{job.grade}</span> : null}
                {job.taken ? <span className="rpg-broker-card-grade">taken</span> : null}
                {job.notice ? <p>{job.notice}</p> : null}
                {job.pay ? <p>Pays {job.pay}.</p> : null}
                {job.intel ? <p className="rpg-broker-card-intel">{job.intel}</p> : null}
              </div>
              <Ask ask={askAbout(card, 'take', job.id)} main onRequest={onRequest}>Take</Ask>
            </li>
          ))}
        </ul>
      ) : null}
      {card.previews.length ? (
        <p className="rpg-broker-card-previews">Above your {word('grade', 'grade')}: {card.previews.join('; ')}</p>
      ) : null}
      {rest.length && onRequest ? (
        <div className="rpg-quest-actions">
          {rest.map((ask) => (
            <Ask ask={ask} key={String(ask.card.target_id)} main={ask.request === 'board'} onRequest={onRequest}>
              {askOnCard(ask.label, card.name)}
            </Ask>
          ))}
        </div>
      ) : null}
    </article>
  );
}
