import type { ReactNode } from 'react';

/** What there is to find at a place, and what a thing has to read, as the world editor's form writes it
 * (finds-and-old-stories.md, sections 3, 4.4 and 6). A field left empty is taken out. A place's spots, with the things
 * lying in them, are written in its JSON. */
type Entity = Record<string, unknown>;
interface FieldsProps { entity: Entity; onChange: (next: Entity) => void }

const ACCESS: Array<[string, string]> = [['', 'As its kind and owner tell (default)'], ['public', 'Anybody'], ['shop', 'Customers, in open hours'], ['private', 'Only who is let in']];
const HARDEST = 20;

const rowsOf = (value: unknown): Entity[] => (Array.isArray(value) ? value.filter((row) => row && typeof row === 'object') as Entity[] : []);

function put(entity: Entity, key: string, value: unknown): Entity {
  const next = { ...entity };
  if (value === '' || value === undefined || (Array.isArray(value) && !value.length)) delete next[key];
  else next[key] = value;
  return next;
}

function TextField({ entity, field, label, onChange }: FieldsProps & { field: string; label: string }) {
  return (
    <label>
      <span>{label}</span>
      <input value={String(entity[field] ?? '')} onChange={(event) => onChange(put(entity, field, event.currentTarget.value))} />
    </label>
  );
}

/** Rows of a place, each a few words side by side. */
function Rows({ entity, field, title, add, blank, onChange, children }: FieldsProps & {
  field: string; title: string; add: string; blank: (rows: Entity[]) => Entity;
  children: (row: Entity, set: (key: string, value: string) => void) => ReactNode;
}) {
  const rows = rowsOf(entity[field]);
  const save = (next: Entity[]) => onChange(put(entity, field, next));
  return (
    <fieldset className="rpg-entity-patterns" aria-label={title}>
      <legend>{title}</legend>
      {rows.map((row, index) => (
        <div className="rpg-entity-kin-row" key={index}>
          {children(row, (key, value) => save(rows.map((other, at) => (at === index ? { ...other, [key]: value } : other))))}
          <button type="button" onClick={() => save(rows.filter((_, at) => at !== index))}>Remove</button>
        </div>
      ))}
      <button type="button" onClick={() => save([...rows, blank(rows)])}>{add}</button>
    </fieldset>
  );
}

function Cell({ row, field, label, set }: { row: Entity; field: string; label: string; set: (key: string, value: string) => void }) {
  return <input aria-label={label} placeholder={label} value={String(row[field] ?? '')} onChange={(event) => set(field, event.currentTarget.value)} />;
}

export function RpgItemFinds({ entity, onChange }: FieldsProps) {
  return (
    <>
      <TextField entity={entity} field="reads" label="Has these words to read (a text id, from the page Texts)" onChange={onChange} />
      <TextField entity={entity} field="clue" label="Marked as (an id an old story or a quest finds it by)" onChange={onChange} />
    </>
  );
}

export function RpgPlaceFinds({ entity, onChange }: FieldsProps) {
  const hidden = entity.hidden === true;
  const freeId = (rows: Entity[]) => {
    const taken = new Set(rows.map((row) => String(row.id ?? '')));
    let count = 1;
    while (taken.has(`${String(entity.id ?? 'place')}:inscription:${count}`)) count += 1;
    return `${String(entity.id ?? 'place')}:inscription:${count}`;
  };
  return (
    <>
      <TextField entity={entity} field="owner_id" label="Belongs to (a person id)" onChange={onChange} />
      <label>
        <span>Who may go in</span>
        <select value={String(entity.access ?? '')} onChange={(event) => onChange(put(entity, 'access', event.currentTarget.value))}>
          {ACCESS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <TextField entity={entity} field="left_by" label="The room of somebody gone (their name, or a person id)" onChange={onChange} />
      <Rows entity={entity} field="inscriptions" title="Words to read here" add="Add an inscription" onChange={onChange}
        blank={(rows) => ({ id: freeId(rows), name: '', reads: '' })}>
        {(row, set) => (
          <>
            <Cell row={row} field="name" label="On what (a stone, a wall)" set={set} />
            <Cell row={row} field="reads" label="Its words (a text id)" set={set} />
          </>
        )}
      </Rows>
      <label>
        <input type="checkbox" checked={hidden} onChange={(event) => {
          const next = { ...entity };
          if (event.currentTarget.checked) next.hidden = true;
          else {
            delete next.hidden;
            delete next.difficulty;
            delete next.roads;
          }
          onChange(next);
        }} />
        <span>Has to be found: on no map and no road until then</span>
      </label>
      {hidden ? (
        <>
          <label>
            <span>How hard it is to find by searching (empty: as hard as anything hidden)</span>
            <input min={1} max={HARDEST} type="number" value={entity.difficulty === undefined ? '' : Number(entity.difficulty)}
              onChange={(event) => onChange(put(entity, 'difficulty', event.currentTarget.value === '' ? '' : Number(event.currentTarget.value)))} />
          </label>
          <Rows entity={entity} field="roads" title="Where its way in comes out" add="Add a way in" blank={() => ({ to: '' })} onChange={onChange}>
            {(row, set) => (
              <>
                <Cell row={row} field="to" label="From (a place id)" set={set} />
                <Cell row={row} field="travel_time" label="How long it takes (5 minutes)" set={set} />
              </>
            )}
          </Rows>
        </>
      ) : null}
    </>
  );
}
