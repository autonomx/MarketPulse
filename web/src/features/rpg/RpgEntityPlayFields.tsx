/**
 * How an entity plays, as the world editor's form writes it (evolution roadmap EV-6): an item's gear (the slot it is
 * worn in, the numbers it fights with, its material) and a character's home, aliases and group, whether they may be
 * asked to join the party, their leanings, their own story and whether they're open to a romance (party.md, 1, 2,
 * 7 and 10). The form edits the entity's
 * structured draft; "Save Canonical Entity" saves it, as an edit of the JSON would. A quest way's ``joins`` (a story
 * recruit) is written in the quest's JSON, with its other marks. A thing's part in a disguise, the trades that call at a
 * place and whether somebody is held captive are here too (stealth-and-intrigue.md, section 17).
 */
import { useState } from 'react';
import { RpgItemFinds, RpgPlaceFinds } from './RpgFindFields';
import { RpgTaughtPatterns } from './RpgTaughtPatterns';
import { asRecord } from './rpgValues';

type Entity = Record<string, unknown>;

const SLOTS: Array<[string, string]> = [
  ['', 'Not worn'], ['main_hand', 'Weapon'], ['off_hand', 'Shield'], ['body', 'Armor'], ['head', 'Helmet'],
  ['cloak', 'Cloak'], ['ring', 'Ring'], ['tool', 'Tool'],
];
const STATS: Array<[string, string]> = [
  ['damage_min', 'Damage from'], ['damage_max', 'Damage to'], ['accuracy_bonus', 'Accuracy'], ['armor', 'Armor'],
  ['defense_bonus', 'Defense bonus'],
];
const RECRUITABLE: Array<[string, string]> = [['', 'When asked'], ['story', 'Only through a story'], ['never', 'Never']];
// The closed list of leanings (rules/dialogue/profiles.py): at most three, each for or against.
const LEANINGS = ['mercy', 'honesty', 'law', 'freedom', 'gain', 'loyalty', 'daring', 'caution'];
const MOST_LEANINGS = 3;
// Whether a person is open to a romance with the hero (rules/dialogue/profiles.py ROMANCE); left empty, it is written in
// play. Whether they'd want to be the only one: empty is yes, the default (Q-179).
const ROMANCE: Array<[string, string]> = [['', 'Written in play'], ['open', 'Open'], ['closed', 'Never'], ['taken', 'Has a partner']];
const EXCLUSIVE: Array<[string, string]> = [['', 'Yes (the default)'], ['no', 'No']];
// What food is made of (living-nature.md, 5.3): an animal eats what fits its diet, and unsaid it is a bit of both.
const FOOD_OF: Array<[string, string]> = [['', 'A bit of both (default)'], ['meat', 'Meat or fish'], ['plants', 'Plants']];
const ITEM_KINDS = new Set(['item', 'equipment', 'weapon', 'armor', 'gear']);
const CHARACTER_KINDS = new Set(['npc', 'character', 'person', 'actor']);
const PLACE_KINDS = new Set(['location', 'place', 'settlement', 'site']);
// The fields that say how an entity plays, as the server names them (genesis/worlds/entity_play_fields.py, which a
// test holds to this list).
export const PLAY_FIELDS = [
  'equipment', 'points', 'covers', 'passes_for', 'disguise_kit', 'callers', 'wards', 'location_id', 'aliases', 'group_id',
  'recruitable', 'personal_story', 'pronouns', 'age_band', 'kin', 'profile', 'captive', 'wanted_by', 'power_user', 'harm', 'teaches_powers',
  'teaches_patterns',
  'moves', 'food_of', 'reads', 'clue', 'inscriptions', 'spots', 'left_by', 'hidden', 'difficulty', 'roads', 'owner_id', 'access',
];

/** What a save sends: the draft, with ``null`` for a play field the opened entity had and the draft no longer has. The
 * server lays the form over the stored entity, so a field merely left out would stay. */
export function withClearedFields(opened: Entity, draft: Entity): Entity {
  const cleared = PLAY_FIELDS.filter((key) => opened[key] !== undefined && opened[key] !== null && draft[key] === undefined);
  return cleared.length ? { ...draft, ...Object.fromEntries(cleared.map((key) => [key, null])) } : draft;
}

export function entityPlayKind(entity: Entity): 'item' | 'character' | 'place' | '' {
  const kind = String(entity.kind ?? '').toLowerCase();
  if (ITEM_KINDS.has(kind) || entity.equipment) return 'item';
  if (CHARACTER_KINDS.has(kind)) return 'character';
  if (PLACE_KINDS.has(kind)) return 'place';
  return '';
}

export function RpgEntityPlayFields({ entity, title, onChange }: { entity: Entity; title: string; onChange: (next: Entity) => void }) {
  const kind = entityPlayKind(entity);
  if (!kind) return null;
  if (kind === 'item') {
    const equipment = asRecord(entity.equipment);
    const stats = asRecord(equipment.stats);
    const setEquipment = (next: Entity) => {
      const rest = { ...entity };
      delete rest.equipment;
      onChange(next.slot ? { ...rest, equipment: next } : rest);
    };
    return (
      <fieldset className="rpg-entity-play-fields" aria-label={`How ${title} plays`}>
        <legend>Gear</legend>
        <label>
          <span>Costs in a fight (points, 2 to 8): one blow, shot or use</span>
          <input min={2} max={8} type="number" value={entity.points === undefined ? '' : Number(entity.points)}
            onChange={(event) => {
              const next = { ...entity };
              if (event.currentTarget.value === '') delete next.points;
              else next.points = Number(event.currentTarget.value);
              onChange(next);
            }} />
        </label>
        <label>
          <span>Worn as</span>
          <select value={String(equipment.slot ?? '')} onChange={(event) => setEquipment({ ...equipment, slot: event.currentTarget.value })}>
            {SLOTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {equipment.slot ? (
          <>
            {STATS.map(([key, label]) => (
              <label key={key}>
                <span>{label}</span>
                <input min={0} max={200} type="number" value={stats[key] === undefined ? '' : Number(stats[key])}
                  onChange={(event) => {
                    const raw = event.currentTarget.value;
                    const next = { ...stats };
                    if (raw === '') delete next[key];
                    else next[key] = Number(raw);
                    setEquipment({ ...equipment, stats: next });
                  }} />
              </label>
            ))}
            <label>
              <span>Material</span>
              <input value={String(equipment.material ?? '')} onChange={(event) => setEquipment({ ...equipment, material: event.currentTarget.value })} />
            </label>
          </>
        ) : null}
        <label>
          <input type="checkbox" checked={entity.covers === true} onChange={(event) => {
            const next = { ...entity };
            if (event.currentTarget.checked) next.covers = true;
            else delete next.covers;
            onChange(next);
          }} />
          <span>Covers the face</span>
        </label>
        <label>
          <span>Passes its wearer off as (a group id, or a trade)</span>
          <input value={String(entity.passes_for ?? '')} onChange={(event) => onChange(without(entity, 'passes_for', event.currentTarget.value))} />
        </label>
        <label>
          <span>Make-up and false hair: how many uses</span>
          <input min={1} max={20} type="number" value={entity.disguise_kit === undefined ? '' : Number(entity.disguise_kit)}
            onChange={(event) => onChange(numbered(entity, 'disguise_kit', event.currentTarget.value))} />
        </label>
        <label>
          <span>As food, it is made of (for an animal)</span>
          <select value={String(entity.food_of ?? '')} onChange={(event) => onChange(without(entity, 'food_of', event.currentTarget.value))}>
            {FOOD_OF.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <RpgItemFinds entity={entity} onChange={onChange} />
        <RpgTaughtPatterns entity={entity} onChange={onChange} />
      </fieldset>
    );
  }
  if (kind === 'place') return <PlaceFields entity={entity} title={title} onChange={onChange} />;
  return <CharacterFields entity={entity} title={title} onChange={onChange} />;
}

/** Whether they take care of the sick (disease-and-medicine.md, section 6): unsaid, their role tells. */
const HEALS: Array<[string, string]> = [['', 'As their role tells (default)'], ['true', 'Yes'], ['false', 'No']];

function PlaceFields({ entity, title, onChange }: { entity: Entity; title: string; onChange: (next: Entity) => void }) {
  const callers = Array.isArray(entity.callers) ? entity.callers.map(String) : [];
  const [typed, setTyped] = useState(callers.join(', '));  // as typed; read into a list when the field is left
  return (
    <fieldset className="rpg-entity-play-fields" aria-label={`How ${title} plays`}>
      <legend>Place</legend>
      <label>
        <span>Trades that come and go here (comma separated)</span>
        <input value={typed} onChange={(event) => setTyped(event.currentTarget.value)} onBlur={() => {
          const next = { ...entity };
          const trades = typed.split(',').map((part) => part.trim()).filter(Boolean);
          if (trades.length) next.callers = trades;
          else delete next.callers;
          onChange(next);
        }} />
      </label>
      <RpgPlaceFinds entity={entity} onChange={onChange} />
    </fieldset>
  );
}

/** Who holds a person when the story begins (stealth-and-intrigue.md, section 15): by whom, where, for what price, and
 * what becomes of them on the day it ends. */
function Captive({ entity, onChange }: { entity: Entity; onChange: (next: Entity) => void }) {
  const held = entity.captive && typeof entity.captive === 'object' ? asRecord(entity.captive) : null;
  const put = (next: Entity) => onChange({ ...entity, captive: next });
  const then = held?.then;
  const movedTo = asRecord(then).moved;
  return (
    <fieldset className="rpg-entity-captive" aria-label="Captive">
      <legend>Captive</legend>
      <label>
        <input type="checkbox" checked={held !== null} onChange={(event) => {
          const next = { ...entity };
          if (event.currentTarget.checked) next.captive = { by: '', at: '' };
          else delete next.captive;
          onChange(next);
        }} />
        <span>Is held when the story begins</span>
      </label>
      {held ? (
        <>
          <label>
            <span>Held by (a group id; empty for people of no group)</span>
            <input value={String(held.by ?? '')} onChange={(event) => put({ ...held, by: event.currentTarget.value })} />
          </label>
          <label>
            <span>Held at (a place id)</span>
            <input value={String(held.at ?? '')} onChange={(event) => put({ ...held, at: event.currentTarget.value })} />
          </label>
          <label>
            <span>The price of letting them go (empty: none is asked)</span>
            <input min={0} type="number" value={held.ransom === undefined ? '' : Number(held.ransom)}
              onChange={(event) => put(numbered(held, 'ransom', event.currentTarget.value))} />
          </label>
          <label>
            <span>Until day (empty: for as long as it takes)</span>
            <input min={1} type="number" value={held.until_day === undefined ? '' : Number(held.until_day)}
              onChange={(event) => {
                const next = numbered(held, 'until_day', event.currentTarget.value);
                if (next.until_day === undefined) delete next.then;
                put(next);
              }} />
          </label>
          {held.until_day !== undefined ? (
            <label>
              <span>And on that day</span>
              <select value={then === 'dead' ? 'dead' : 'moved'} onChange={(event) => put({
                ...held, then: event.currentTarget.value === 'dead' ? 'dead' : { moved: '' },
              })}>
                <option value="moved">They are moved</option>
                <option value="dead">They are killed</option>
              </select>
            </label>
          ) : null}
          {held.until_day !== undefined && then !== 'dead' ? (
            <label>
              <span>Moved to (a place id)</span>
              <input value={String(movedTo ?? '')} onChange={(event) => put({ ...held, then: { moved: event.currentTarget.value } })} />
            </label>
          ) : null}
        </>
      ) : null}
    </fieldset>
  );
}

function CharacterFields({ entity, title, onChange }: { entity: Entity; title: string; onChange: (next: Entity) => void }) {
  const aliases = Array.isArray(entity.aliases) ? entity.aliases.map(String) : [];
  const [typed, setTyped] = useState(aliases.join(', '));  // as typed; read into a list when the field is left
  return (
    <fieldset className="rpg-entity-play-fields" aria-label={`How ${title} plays`}>
      <legend>Character</legend>
      <label>
        <span>Home (a place id)</span>
        <input value={String(entity.location_id ?? '')} onChange={(event) => onChange({ ...entity, location_id: event.currentTarget.value })} />
      </label>
      <label>
        <span>Aliases (comma separated)</span>
        <input value={typed} onChange={(event) => setTyped(event.currentTarget.value)} onBlur={() => onChange({
          ...entity, aliases: typed.split(',').map((part) => part.trim()).filter(Boolean),
        })} />
      </label>
      <label>
        <span>Group (a group id)</span>
        <input value={String(entity.group_id ?? entity.faction_id ?? '')} onChange={(event) => onChange({ ...entity, group_id: event.currentTarget.value })} />
      </label>
      <label>
        <span>Joins the party</span>
        <select value={String(entity.recruitable ?? '')} onChange={(event) => onChange(without(entity, 'recruitable', event.currentTarget.value))}>
          {RECRUITABLE.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>
        <span>Tends the sick and the wounded</span>
        <select value={typeof entity.heals === 'boolean' ? String(entity.heals) : ''} onChange={(event) => {
          const { heals: _heals, ...rest } = entity;
          void _heals;
          onChange(event.currentTarget.value ? { ...rest, heals: event.currentTarget.value === 'true' } : rest);
        }}>
          {HEALS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>
        <span>Their own story (a quest id)</span>
        <input value={String(entity.personal_story ?? '')} onChange={(event) => onChange(without(entity, 'personal_story', event.currentTarget.value))} />
      </label>
      <Leanings entity={entity} onChange={onChange} />
      <Kin entity={entity} onChange={onChange} />
      <Captive entity={entity} onChange={onChange} />
      <RpgTaughtPatterns entity={entity} person onChange={onChange} />
    </fieldset>
  );
}

const KIN_TIES: Array<[string, string]> = [
  ['partner', 'their partner'], ['parent', 'their parent'], ['child', 'their child'], ['sibling', 'their sibling'],
  ['guardian', 'their guardian'], ['ward', 'their ward'],
];
const KIN_STATES: Array<[string, string]> = [['couple', 'together'], ['wed', 'married'], ['separated', 'separated']];
/** The server's choices (`foundation/state/pronouns.py`). */
const PRONOUNS = ['she/her', 'he/him', 'they/them'];
const AGE_BANDS: Array<[string, string]> = [['', 'an adult (default)'], ['child', 'a child'], ['youth', 'a youth'], ['elder', 'an elder']];

/** A person's kin and age band (family.md, section 14): each tie names what another person of the world is to them,
 * with an id the editor makes; publishing checks the graph (one partner each, every tie whole). */
function Kin({ entity, onChange }: { entity: Entity; onChange: (next: Entity) => void }) {
  const rows = Array.isArray(entity.kin) ? entity.kin.map(asRecord) : [];
  const owner = String(entity.id ?? 'person');
  const put = (next: Entity[]) => {
    const out = { ...entity };
    if (next.length) out.kin = next;
    else delete out.kin;
    onChange(out);
  };
  const set = (index: number, patch: Entity) => put(rows.map((row, at) => {
    if (at !== index) return row;
    const next = { ...row, ...patch };
    if (next.tie !== 'partner') delete next.state;
    return next;
  }));
  const used = rows.map((row) => Number(String(row.id ?? '').split(':').pop())).filter(Number.isFinite);
  return (
    <div className="rpg-entity-kin">
      <label>
        <span>Pronouns</span>
        <select value={String(entity.pronouns ?? '')} onChange={(event) => onChange(without(entity, 'pronouns', event.currentTarget.value))}>
          <option value="">Not said: called by name</option>
          {PRONOUNS.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <label>
        <span>Age</span>
        <select value={String(entity.age_band ?? '')} onChange={(event) => onChange(without(entity, 'age_band', event.currentTarget.value))}>
          {AGE_BANDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {rows.map((row, index) => (
        <div className="rpg-entity-kin-row" key={String(row.id ?? index)}>
          <input aria-label="Kin (a person id)" placeholder="a person id" value={String(row.with ?? '')}
            onChange={(event) => set(index, { with: event.currentTarget.value })} />
          <select aria-label="Is" value={String(row.tie ?? 'sibling')} onChange={(event) => set(index, { tie: event.currentTarget.value })}>
            {KIN_TIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {row.tie === 'partner' ? (
            <select aria-label="Bond" value={String(row.state ?? 'couple')} onChange={(event) => set(index, { state: event.currentTarget.value })}>
              {KIN_STATES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          ) : null}
          <button type="button" onClick={() => put(rows.filter((_, at) => at !== index))}>Remove</button>
        </div>
      ))}
      <button type="button" onClick={() => put([...rows, { id: `kin:${owner}:${Math.max(0, ...used) + 1}`, tie: 'sibling', with: '' }])}>
        Add kin
      </button>
    </div>
  );
}

function without(entity: Entity, key: string, value: string): Entity {
  const next = { ...entity };
  if (value.trim()) next[key] = value;
  else delete next[key];
  return next;
}

function numbered(entity: Entity, key: string, raw: string): Entity {
  const next = { ...entity };
  if (raw === '') delete next[key];
  else next[key] = Number(raw);
  return next;
}

function Leanings({ entity, onChange }: { entity: Entity; onChange: (next: Entity) => void }) {
  const profile = asRecord(entity.profile);
  if (!Object.keys(asRecord(profile.temperament)).length) {
    // A profile is kept only whole (temperament and bio, rules/dialogue/profiles.checked_profile): without one, the
    // game writes the person's leanings in play.
    return <p className="rpg-entity-leanings-note">Leanings and romance are part of a written profile (its temperament and bio); without one, they are written in play.</p>;
  }
  const leanings = asRecord(profile.leanings);
  const held = LEANINGS.filter((name) => leanings[name] === 'for' || leanings[name] === 'against').length;
  const set = (name: string, stance: string) => {
    const next = { ...leanings };
    if (stance) next[name] = stance;
    else delete next[name];
    onChange({ ...entity, profile: { ...profile, leanings: next } });
  };
  const setProfile = (key: string, value: unknown) => {
    const next = { ...profile };
    if (value === undefined) delete next[key];
    else next[key] = value;
    onChange({ ...entity, profile: next });
  };
  return (
    <>
    <label>
      <span>Open to romance</span>
      <select value={String(profile.romance ?? '')} onChange={(event) => setProfile('romance', event.currentTarget.value || undefined)}>
        {ROMANCE.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    <label>
      <span>Wants to be the only one</span>
      <select value={profile.exclusive === false ? 'no' : ''} onChange={(event) => setProfile('exclusive', event.currentTarget.value === 'no' ? false : undefined)}>
        {EXCLUSIVE.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    <fieldset className="rpg-entity-leanings" aria-label="Leanings">
      <legend>Leanings (what the party judges the hero's deeds by; at most {MOST_LEANINGS})</legend>
      {LEANINGS.map((name) => (
        <label key={name}>
          <span>{name[0].toUpperCase() + name.slice(1)}</span>
          <select value={String(leanings[name] ?? '')} onChange={(event) => set(name, event.currentTarget.value)}
            disabled={!leanings[name] && held >= MOST_LEANINGS}>
            <option value="">No leaning</option>
            <option value="for">For</option>
            <option value="against">Against</option>
          </select>
        </label>
      ))}
    </fieldset>
    </>
  );
}
