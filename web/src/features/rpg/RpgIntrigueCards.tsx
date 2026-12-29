import { guiseLine, heldLine, type RpgCaptivePreview, type RpgHearingPreview, type RpgIntriguePreview } from './rpgIntrigue';
import './RpgIntrigueCards.css';

/** The status row (stealth-and-intrigue.md, 18): how the hero goes, and that nobody sees them. */
export function RpgIntrigueStatus({ intrigue }: { intrigue?: RpgIntriguePreview }) {
  if (!intrigue?.guise && !intrigue?.hidden) return null;
  return (
    <div className="rpg-intrigue-status">
      {intrigue.guise ? <p aria-label="Your guise" title={intrigue.guise.holds}>{guiseLine(intrigue.guise)}</p> : null}
      {intrigue.hidden ? <p aria-label="Hidden"><strong>Hidden</strong> {intrigue.hidden}</p> : null}
    </div>
  );
}

/** The guise on the hero's sheet: the look, the name, how it holds, what it is looked for, who sees through it. */
export function RpgGuiseCard({ intrigue }: { intrigue?: RpgIntriguePreview }) {
  const guise = intrigue?.guise;
  if (!guise) return null;
  return (
    <section aria-label="Your guise" className="rpg-card rpg-intrigue-card">
      <p className="eyebrow">Your guise</p>
      <p><strong>{guiseLine(guise)}</strong></p>
      {guise.holds ? <p>{guise.holds}</p> : null}
      {guise.wanted?.length ? <p>The watch here looks for this look: {guise.wanted.join('; ')}.</p> : null}
      {guise.seenThrough?.length ? <p>{guise.seenThrough.join(', ')} {guise.seenThrough.length > 1 ? 'know' : 'knows'} who you are.</p> : null}
      <small>Whether anybody else believes it, you can only tell by what they do.</small>
    </section>
  );
}

function hearingTime(hearing: RpgHearingPreview): string {
  return hearing.open ? `The court sits${hearing.place ? ` at ${hearing.place}` : ''}.`
    : `${hearing.when.charAt(0).toUpperCase()}${hearing.when.slice(1)}${hearing.place ? `, at ${hearing.place}` : ''}.`;
}

/** The hearing on the hero's sheet: the charges with what is known of the evidence, the bail and the moves left. */
export function RpgHearingCard({ intrigue }: { intrigue?: RpgIntriguePreview }) {
  const hearing = intrigue?.hearing;
  if (!hearing) return null;
  return (
    <section aria-label="Your hearing" className="rpg-card rpg-intrigue-card">
      <p className="eyebrow">Your hearing</p>
      <p><strong>{hearing.law}</strong> {hearingTime(hearing)}</p>
      <ul aria-label="The charges">
        {hearing.charges.map((charge, index) => (
          <li key={`${index}:${charge.offence}`}>
            <strong>{charge.offence}</strong>
            {charge.evidence.map((line, at) => <p key={`${at}:${line}`}>{line}</p>)}
            {charge.stands ? <p><em>{charge.stands}</em></p> : null}
          </li>
        ))}
      </ul>
      {hearing.bail ? <p>{hearing.bail}</p> : null}
      {hearing.movesLeft !== undefined ? (
        <p>{hearing.movesLeft === 0 ? 'Nothing more to say: the finding comes next.' : `You can still do ${hearing.movesLeft} thing${hearing.movesLeft === 1 ? '' : 's'} before the finding.`}</p>
      ) : null}
    </section>
  );
}

/** A companion of the hero's who is held, on their own card in the party. */
export function RpgHeldMember({ captive }: { captive?: RpgCaptivePreview }) {
  if (!captive) return null;
  return (
    <span className="rpg-party-held">
      {heldLine(captive)}{captive.until ? <small> {captive.until}</small> : null}
    </span>
  );
}

/** What stands beside the quests: the hearing to be at, those held who aren't of the party, and help in the cells. */
export function RpgIntrigueGoals({ intrigue }: { intrigue?: RpgIntriguePreview }) {
  const others = (intrigue?.captives ?? []).filter((captive) => !captive.companion);
  const { hearing, help } = intrigue ?? {};
  if (!hearing && !help && !others.length) return null;
  return (
    <section aria-label="Waiting on you" className="rpg-card rpg-intrigue-card">
      <p className="eyebrow">Waiting on you</p>
      <ul>
        {hearing ? <li><strong>Your hearing</strong><p>{hearingTime(hearing)}</p></li> : null}
        {help ? <li><strong>{help.name} came by</strong><p>They brought you {help.brought}.</p></li> : null}
        {others.map((captive) => (
          <li key={captive.npcId}>
            <strong>{captive.name}</strong>
            <p>{heldLine(captive)}</p>
            {captive.until ? <p>{captive.until}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the hero told somebody they are called: in the same words whether it is believed or not. */
export function RpgToldName({ name, told }: { name: string; told?: string }) {
  return told ? <p className="rpg-told-name">You have told {name} you are {told}.</p> : null;
}
