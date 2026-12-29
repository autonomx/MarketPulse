import { useState, type ReactNode } from 'react';
import { PersonBadge } from './figures/PersonBadge';
import { RpgFollowButton, RpgPersonMoves, type RpgLifeStoryFollowing } from './RpgLifeStoryCards';
import { RpgLoreEntryPanel } from './RpgLoreEntryPanel';
import { isPersonEntry, useRpgLoreLinks } from './rpgLoreLinks';
import { RpgLorePanel } from './RpgLorePanel';
import { RpgFamilyCard } from './RpgFamilyCard';
import { RpgPoliticsCards } from './RpgPoliticsCards';
import { RpgWorldPeople } from './RpgWorldPeople';
import type { RpgAnimalPreview } from './rpgAnimal';
import type { RpgFamilyCardPreview } from './rpgFamily';
import type { RpgPoliticsPreview } from './rpgPolitics';
import type { RpgNpcRelationshipPreview, RpgPartyMemberPreview, RpgWorldStateRowPreview } from './rpgUiTypes';
import type { RpgTalkTo } from './useRpgAddressee';
import './RpgWorldRail.css'; // the relationship and condition rows
import './RpgWorldPanel.css';

type RpgWorldTab = 'here' | 'lore' | 'people' | 'family' | 'politics' | 'conditions';

interface RpgWorldPanelProps {
  /** The animal that follows the hero, and the turn a button on its card plays (living-nature.md, 8). */
  animal?: RpgAnimalPreview;
  onCardAction?: (command: string, card: Record<string, unknown>) => void;
  /** The hero's household and family acts (family.md, step 7); absent for a hero with no household or kin. */
  family?: RpgFamilyCardPreview;
  /** Whose life story the player follows and could follow (life-stories.md, 2), and the turn that chooses. */
  follow?: { following: RpgLifeStoryFollowing; sessionId?: string; onChanged?: () => void };
  /** The map and who is here, on a screen too narrow to keep them beside the story. */
  here?: ReactNode;
  npcRelationships: RpgNpcRelationshipPreview[];
  /** Back from an entry opened in another panel (the Journal) to that panel; absent when it was opened elsewhere. */
  loreReturn?: { label: string; go: () => void };
  onSelectCommand: (command: string) => void;
  partyMembers: RpgPartyMemberPreview[];
  /** The campaign whose lore this is. */
  sessionId?: string;
  /** Who governs here, and a ruler's court and wars (politics.md, section 21); absent in a world without politics. */
  politics?: RpgPoliticsPreview;
  /** Who is here to speak to, and whom the next line is said to. */
  talk?: RpgTalkTo;
  worldStateRows: RpgWorldStateRowPreview[];
}

/** The entry a name opened: a person's with their picture, and a way to speak to them while they are here. */
function OpenedEntry({ backTo, entryId, follow, onBack, partyMembers, talk }: Pick<
  RpgWorldPanelProps, 'follow' | 'partyMembers' | 'talk'
> & {
  backTo: string; entryId: string; onBack: () => void;
}) {
  const here = talk?.people.find((person) => person.id === entryId);
  const linkable = useRpgLoreLinks()?.linkable;
  const name = here?.name ?? linkable?.find((entry) => entry.entry_id === entryId)?.names[0] ?? 'this person';
  const look = here?.look ?? partyMembers.find((member) => member.npcId === entryId)?.look;
  return (
    <RpgLoreEntryPanel
      actions={(
        <>
          {!here || !talk ? null : talk.addressee === entryId
            ? <p className="rpg-lore-entry-talking">You are talking to them: your next line goes to {here.name}.</p>
            : <button className="rpg-lore-entry-talk" onClick={() => talk.pick(entryId)} type="button">Talk to {here.name}</button>}
          <RpgFollowButton {...follow} key={entryId} name={name} npcId={entryId} />
          <RpgPersonMoves {...follow} key={`moves:${entryId}`} name={name} npcId={entryId} />
        </>
      )}
      backTo={backTo}
      badge={look ? <PersonBadge look={look} seed={entryId} /> : null}
      onBack={onBack}
    />
  );
}

/** What the hero knows of the world beyond this scene: its lore, its people and how things stand. A name opened
 * anywhere on the play screen shows here: a person under People, anything else under Lore. */
export function RpgWorldPanel({
  animal, family, follow, here, loreReturn, npcRelationships, onCardAction, onSelectCommand, partyMembers, politics, sessionId = '', talk, worldStateRows,
}: RpgWorldPanelProps) {
  const tabs: Array<{ id: RpgWorldTab; label: string }> = [
    ...(here ? [{ id: 'here' as const, label: 'Here' }] : []),
    { id: 'lore', label: 'Lore' },
    { id: 'people', label: 'People' },
    ...(family ? [{ id: 'family' as const, label: 'Family' }] : []),
    ...(politics ? [{ id: 'politics' as const, label: 'Politics' }] : []),
    { id: 'conditions', label: 'Conditions' },
  ];
  const [chosenTab, setChosenTab] = useState<RpgWorldTab>(here ? 'here' : 'lore');
  const lore = useRpgLoreLinks();
  const entryId = lore?.openEntryId ?? '';
  const entryTab = entryId ? (isPersonEntry(entryId, lore?.linkable ?? []) ? 'people' : 'lore') : null;
  const activeTab = entryTab ?? chosenTab;
  const chooseTab = (tab: RpgWorldTab) => {
    lore?.close();
    setChosenTab(tab);
  };
  const entry = entryTab ? (
    <OpenedEntry
      backTo={loreReturn?.label ?? (entryTab === 'people' ? 'People' : 'Lore')}
      entryId={entryId}
      follow={follow}
      onBack={() => {
        chooseTab(entryTab);
        if (loreReturn) loreReturn.go();
        else document.getElementById(`rpg-world-${entryTab}-tab`)?.focus(); // Back itself is gone
      }}
      partyMembers={partyMembers}
      talk={talk}
    />
  ) : null;

  return (
    <div className="rpg-world-panel">
      <div className="rpg-tabs" role="tablist" aria-label="World">
        {tabs.map((tab) => (
          <button
            aria-controls={`rpg-world-${tab.id}-panel`}
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'active' : undefined}
            id={`rpg-world-${tab.id}-tab`}
            key={tab.id}
            onClick={() => chooseTab(tab.id)}
            role="tab"
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>
      {activeTab === 'here' && here ? (
        <div aria-labelledby="rpg-world-here-tab" id="rpg-world-here-panel" role="tabpanel">{here}</div>
      ) : null}
      {activeTab === 'family' && family ? (
        <div aria-labelledby="rpg-world-family-tab" id="rpg-world-family-panel" role="tabpanel">
          <RpgFamilyCard family={family} onSelectCommand={onSelectCommand} />
        </div>
      ) : null}
      {activeTab === 'politics' && politics ? (
        <div aria-labelledby="rpg-world-politics-tab" id="rpg-world-politics-panel" role="tabpanel"><RpgPoliticsCards politics={politics} /></div>
      ) : null}
      {activeTab === 'lore' ? (entry
        ? <div aria-labelledby="rpg-world-lore-tab" id="rpg-world-lore-panel" role="tabpanel">{entry}</div>
        : <RpgLorePanel labelledById="rpg-world-lore-tab" panelId="rpg-world-lore-panel" sessionId={sessionId} />) : null}
      {activeTab === 'people' ? (
        <div aria-labelledby="rpg-world-people-tab" className="rpg-world-people" id="rpg-world-people-panel" role="tabpanel">
          {entry ?? (
            <RpgWorldPeople animal={animal} npcRelationships={npcRelationships} onCardAction={onCardAction} onSelectCommand={onSelectCommand}
              partyMembers={partyMembers} peopleHere={talk?.people ?? []} />
          )}
        </div>
      ) : null}
      {activeTab === 'conditions' ? (
        <div aria-labelledby="rpg-world-conditions-tab" className="rpg-world-state" id="rpg-world-conditions-panel" role="tabpanel">
          {worldStateRows.length ? worldStateRows.map((row) => (
            <div className="rpg-world-state-row" key={row.label} title={row.hint}>
              <span aria-hidden="true">{row.icon}</span>
              <span>{row.label}</span>
              <strong>{row.value}</strong>
              {row.hint ? <small className="rpg-world-state-hint">{row.hint}</small> : null}
            </div>
          )) : <p className="rpg-empty-state">Nothing is known of the conditions here yet.</p>}
        </div>
      ) : null}
    </div>
  );
}
