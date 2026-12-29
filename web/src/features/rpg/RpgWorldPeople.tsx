import type { ReactNode } from 'react';
import { PersonBadge } from './figures/PersonBadge';
import { entryNamed, useRpgLoreLinks } from './rpgLoreLinks';
import { RpgAnimalCard } from './RpgAnimalCard';
import type { RpgAnimalPreview } from './rpgAnimal';
import type { RpgNpcRelationshipPreview, RpgPartyMemberPreview, RpgPersonHerePreview } from './rpgUiTypes';

const RPG_PARTY_CAPACITY = 4;

/** A person's name that opens who they are; the whole of its row answers. Plain text when there is no entry to open. */
function PersonName({ id, name }: { id?: string; name: string }) {
  const lore = useRpgLoreLinks();
  const entryId = lore?.sessionId ? id || entryNamed(name, lore.linkable) : '';
  if (!lore || !entryId) return <strong>{name}</strong>;
  return (
    <button className="rpg-person-open" onClick={() => lore.open(entryId)} title={`About ${name}`} type="button">
      <strong>{name}</strong>
    </button>
  );
}

function PeopleSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section aria-label={title} className="rpg-world-panel-section">
      <h3>{title}</h3>
      <div className="rpg-list-stack">{children}</div>
    </section>
  );
}

interface RpgWorldPeopleProps {
  /** The animal that follows the hero (living-nature.md, 8). */
  animal?: RpgAnimalPreview;
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  npcRelationships: RpgNpcRelationshipPreview[];
  onSelectCommand: (command: string) => void;
  partyMembers: RpgPartyMemberPreview[];
  peopleHere: RpgPersonHerePreview[];
}

/** The people of the World panel: who is here, who travels with the hero and whom they know. Each opens who they are. */
export function RpgWorldPeople({ animal, npcRelationships, onCardAction, onSelectCommand, partyMembers, peopleHere }: RpgWorldPeopleProps) {
  const others = peopleHere.filter((person) => !partyMembers.some((member) => member.npcId === person.id));
  return (
    <>
      {others.length ? (
        <PeopleSection title="Here now">
          {others.map((person) => (
            <article className="rpg-list-row rpg-person-row" key={person.id}>
              {person.look ? <PersonBadge look={person.look} seed={person.id} />
                : <span className="rpg-avatar rpg-avatar-small" aria-hidden="true">{person.name[0]}</span>}
              <PersonName id={person.id} name={person.name} />
            </article>
          ))}
        </PeopleSection>
      ) : null}
      <section aria-label="Party members" className="rpg-world-panel-section">
        <div className="rpg-section-heading">
          <h3>Party</h3>
          <span>{partyMembers.length} / {RPG_PARTY_CAPACITY}</span>
        </div>
        <div className="rpg-list-stack">
          {partyMembers.map((member) => (
            <article className="rpg-list-row rpg-person-row" key={member.name}>
              {member.look ? <PersonBadge className="rpg-party-badge" look={member.look} seed={member.npcId ?? member.name} /> : <span className="rpg-icon-tile" aria-hidden="true">{member.avatar}</span>}
              <div>
                <PersonName id={member.npcId} name={member.name} />
                <span>{member.role} · {member.hp}</span>
              </div>
            </article>
          ))}
          {animal ? <RpgAnimalCard animal={animal} onCardAction={onCardAction} onSelectCommand={onSelectCommand} /> : null}
        </div>
        <button
          className="rpg-secondary-button"
          disabled={partyMembers.length >= RPG_PARTY_CAPACITY}
          onClick={() => onSelectCommand('Ask a trusted companion to join the party.')}
          type="button"
        >
          + Add companion
        </button>
      </section>
      <PeopleSection title="People you know">
        {npcRelationships.length ? (
          npcRelationships.map((npc) => (
            <article className="rpg-relationship-row rpg-person-row" key={npc.name}>
              <span className="rpg-avatar rpg-avatar-small" aria-hidden="true">{npc.name[0]}</span>
              <PersonName name={npc.name} />
              <small>{npc.stance}</small>
              {npc.member || npc.dead ? null : (
                <>
                  <span className="rpg-party-health"><span style={{ width: `${npc.score}%` }} /></span>
                  <small>{npc.score}</small>
                </>
              )}
            </article>
          ))
        ) : (
          <p className="rpg-empty-state">No one here knows you well yet.</p>
        )}
      </PeopleSection>
    </>
  );
}
