/** The makings a person teaches or a writing holds (professions.md, 4 and 11): each its thing by its id; a teacher's
 * with a price and hours of their own, else the game's. An empty list takes the field out. */
type Entity = Record<string, unknown>;

function rowsOf(value: unknown): Entity[] {
  const rows = Array.isArray(value) ? value : value ? [value] : [];
  return rows.map((row) => (typeof row === 'string' ? { item_id: row } : { ...(row as Entity) }));
}

const FIGURES: Array<[string, string, number, number?]> = [
  ['price', 'Price in the smallest coin (empty: by its worth)', 0], ['hours', 'Hours, ten at most (empty: by its rarity)', 1, 10],
];

export function RpgTaughtPatterns({ entity, person = false, onChange }: { entity: Entity; person?: boolean; onChange: (next: Entity) => void }) {
  const rows = rowsOf(entity.teaches_patterns);
  const put = (next: Entity[]) => {
    const rest = { ...entity };
    delete rest.teaches_patterns;
    onChange(next.length ? { ...rest, teaches_patterns: next } : rest);
  };
  const set = (index: number, key: string, value: unknown) => put(rows.map((row, at) => {
    if (at !== index) return row;
    const next = { ...row };
    if (value === undefined) delete next[key];
    else next[key] = value;
    return next;
  }));
  return (
    <fieldset className="rpg-entity-patterns" aria-label={person ? 'Teaches how to make' : 'Holds how to make'}>
      <legend>{person ? 'Teaches how to make' : 'Holds how to make'}</legend>
      {rows.map((row, index) => (
        <div className="rpg-entity-kin-row" key={index}>
          <input aria-label="Thing (an item id)" placeholder="an item id" value={String(row.item_id ?? '')}
            onChange={(event) => set(index, 'item_id', event.currentTarget.value)} />
          {person ? FIGURES.map(([key, label, least, most]) => (
            <input aria-label={label} key={key} min={least} max={most} placeholder={key} type="number" value={row[key] === undefined ? '' : Number(row[key])}
              onChange={(event) => set(index, key, event.currentTarget.value === '' ? undefined : Number(event.currentTarget.value))} />
          )) : null}
          <button type="button" onClick={() => put(rows.filter((_, at) => at !== index))}>Remove</button>
        </div>
      ))}
      <button type="button" onClick={() => put([...rows, { item_id: '' }])}>Add a making</button>
    </fieldset>
  );
}
