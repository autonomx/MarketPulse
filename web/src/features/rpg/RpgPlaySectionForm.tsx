import { useState } from 'react';
import type { RpgPlaySectionsReferences } from './api/rpgWorldPlaySectionsClient';
import { CONDUCT_WORDS, conductChoice, conductMark } from './rpgConductSectionFields';
import { CHECK_KINDS, CONDITION_SUBJECTS, priceTotal, storedPrice, type CoinUnit, type NameOf, type PlayField, type PlayRow, type PlayRows, type RefKind } from './rpgPlaySectionFields';

/** A play section's rows as a form (RQ-4.1): each row a collapsible card of its fields; lists within lists. */

interface FormContext {
  refs: RpgPlaySectionsReferences;
  name: NameOf;
  coins?: CoinUnit[] | null;  // the world's own money; prices are written in it and stored as internal units
}

const REF_LABELS: Record<RefKind, string> = {
  people: 'People', places: 'Places', items: 'Items', creatures: 'Creatures', regions: 'Regions', quests: 'Quests', shots: 'Ammunition',
  settlements: 'Settlements',
  groups: 'Groups', trades: 'Trades', offices: 'Offices', making_trades: 'Trades', stations: 'Stations', goods_groups: 'Goods',
  ground_goods: 'Goods', grounds: 'Kinds of ground', gear_kinds: 'Kinds of gear', properties: 'What a piece can have',
  spots: 'Spots', inscriptions: 'Inscriptions', things: 'Things',
};

/** A condition on the world's facts (EV-1), ``{fact: value}``, as an author writes it: ``fact=value, …``. */
function factsText(value: unknown): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  return Object.entries(value as Record<string, unknown>).map(([fact, held]) => `${fact}=${String(held)}`).join(', ');
}

function parseFacts(text: string): Record<string, string | number | boolean> {
  const facts: Record<string, string | number | boolean> = {};
  for (const part of text.split(',')) {
    const [fact, raw = 'true'] = part.split('=').map((piece) => piece.trim());
    if (!fact) continue;
    facts[fact] = raw === 'true' ? true : raw === 'false' ? false : /^-?\d+$/.test(raw) ? Number(raw) : raw;
  }
  return facts;
}

function numberOr(value: string, nullable: boolean | undefined): number | null {
  if (value.trim() === '') return nullable ? null : 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function RefSelect({ field, value, onChange, context }: {
  field: Extract<PlayField, { kind: 'ref' }>;
  value: unknown;
  onChange: (next: string) => void;
  context: FormContext;
}) {
  const current = typeof value === 'string' ? value : '';
  const known = field.refs.some((kind) => context.refs[kind].some((row) => row.id === current));
  return (
    <select value={current} onChange={(event) => onChange(event.currentTarget.value)}>
      <option value="">{field.optional ?? 'Choose…'}</option>
      {current && !known ? <option value={current}>{current} (not in this world)</option> : null}
      {field.refs.map((kind) => (
        <optgroup key={kind} label={REF_LABELS[kind]}>
          {context.refs[kind].map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

/** Several of the world's, each by name: those chosen, and one more to choose. */
function RefsInput({ field, value, onChange, context }: {
  field: Extract<PlayField, { kind: 'refs' }>;
  value: unknown;
  onChange: (next: string[]) => void;
  context: FormContext;
}) {
  const chosen = Array.isArray(value) ? value.map(String) : [];
  const known = new Map(field.refs.flatMap((kind) => context.refs[kind].map((row) => [row.id, row.name] as const)));
  return (
    <span className="rpg-play-refs">
      {chosen.map((id) => (
        <button aria-label={`Take out ${known.get(id) ?? id}`} className="rpg-secondary-button" key={id} type="button" onClick={() => onChange(chosen.filter((other) => other !== id))}>
          {known.get(id) ?? `${id} (not in this world)`} ×
        </button>
      ))}
      {chosen.length < (field.max ?? Infinity) ? (
        <select aria-label="Add one" value="" onChange={(event) => { if (event.currentTarget.value) onChange([...chosen, event.currentTarget.value]); }}>
          <option value="">Add…</option>
          {[...known].filter(([id]) => !chosen.includes(id)).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      ) : null}
    </span>
  );
}

function LeverInput({ value, onChange, context }: { value: unknown; onChange: (next: string) => void; context: FormContext }) {
  const [kind, subject = ''] = String(value ?? 'defeat:').split(/:(.*)/s);
  const refs = kind === 'quest' ? context.refs.quests : context.refs.creatures;
  return (
    <span className="rpg-play-lever">
      <select aria-label="Pulled by" value={kind} onChange={(event) => onChange(`${event.currentTarget.value}:`)}>
        <option value="defeat">Defeating a creature</option>
        <option value="quest">Finishing a quest</option>
      </select>
      <select aria-label={kind === 'quest' ? 'Quest' : 'Creature'} value={subject} onChange={(event) => onChange(`${kind}:${event.currentTarget.value}`)}>
        <option value="">Choose…</option>
        {subject && !refs.some((row) => row.id === subject) ? <option value={subject}>{subject} (not in this world)</option> : null}
        {refs.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
    </span>
  );
}

function ConductSelect({ value, onChange }: { value: unknown; onChange: (next: PlayRow) => void }) {
  const current = conductChoice(value);
  const known = CONDUCT_WORDS.some(([scale, , words]) => words.some((word) => `${scale}:${word.toLowerCase()}` === current));
  return (
    <select value={current} onChange={(event) => onChange(conductMark(event.currentTarget.value))}>
      <option value="">Anyone</option>
      {current && !known ? <option value={current}>{current} (no word of the hero’s conduct)</option> : null}
      {CONDUCT_WORDS.map(([scale, label, words]) => (
        <optgroup key={scale} label={label}>
          {words.map((word) => <option key={word} value={`${scale}:${word.toLowerCase()}`}>{word}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function SubjectInput({ kind, value, onChange, context }: { kind: unknown; value: unknown; onChange: (next: string) => void; context: FormContext }) {
  const refs = CONDITION_SUBJECTS[String(kind ?? '')];
  const current = typeof value === 'string' ? value : '';
  if (kind === 'fact') {  // a world fact names itself (``quest:id:revealed``); there is no list to choose from
    return <input aria-label="Fact" type="text" value={current} onChange={(event) => onChange(event.currentTarget.value)} />;
  }
  if (!refs) {
    return (
      <select aria-label="Check" value={current} onChange={(event) => onChange(event.currentTarget.value)}>
        <option value="">Choose…</option>
        {current && !CHECK_KINDS.some(([option]) => option === current) ? <option value={current}>{current} (not a check)</option> : null}
        {CHECK_KINDS.map(([option, label]) => <option key={option} value={option}>{label}</option>)}
      </select>
    );
  }
  if (kind === 'companion') {
    const people = context.refs.people;
    return (
      <select aria-label="Companion" value={current} onChange={(event) => onChange(event.currentTarget.value)}>
        <option value="">Choose…</option>
        <option value="anyone">Anyone</option>
        {current && current !== 'anyone' && !people.some((row) => row.id === current) ? <option value={current}>{current} (not in this world)</option> : null}
        {people.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
    );
  }
  return <RefSelect field={{ key: 'subject', label: REF_LABELS[refs[0]], kind: 'ref', refs }} value={current} onChange={onChange} context={context} />;
}

function PriceInput({ value, onChange, nullable, coins }: { value: unknown; onChange: (next: PlayRow | null) => void; nullable?: boolean; coins?: CoinUnit[] | null }) {
  if (value === null || value === undefined) {
    return nullable
      ? <button className="rpg-secondary-button" type="button" onClick={() => onChange({ gold: 0, silver: 1, copper: 0 })}>Set a price</button>
      : null;
  }
  const price = value as PlayRow;
  if (coins && coins.length) {
    // A world with money of its own (world-economy.md, 3): the author writes the price in its coins, saved as the total.
    let left = priceTotal(price);
    const amounts = coins.map((coin) => { const amount = Math.floor(left / coin.worth); left -= amount * coin.worth; return amount; });
    return (
      <span className="rpg-play-price">
        {coins.map((coin, index) => (
          <label key={coin.id}>
            <input min={0} type="number" value={amounts[index]} onChange={(event) => {
              const next = amounts.map((amount, at) => (at === index ? Number(numberOr(event.currentTarget.value, false)) : amount));
              onChange(storedPrice(next.reduce((sum, amount, at) => sum + amount * coins[at].worth, 0)));
            }} />
            <span>{coin.plural}</span>
          </label>
        ))}
        {nullable ? <button className="rpg-secondary-button" type="button" onClick={() => onChange(null)}>No price</button> : null}
      </span>
    );
  }
  return (
    <span className="rpg-play-price">
      {(['gold', 'silver', 'copper'] as const).map((coin) => (
        <label key={coin}>
          <input min={0} type="number" value={Number(price[coin] ?? 0)} onChange={(event) => onChange({ ...price, [coin]: numberOr(event.currentTarget.value, false) })} />
          <span>{coin}</span>
        </label>
      ))}
      {nullable ? <button className="rpg-secondary-button" type="button" onClick={() => onChange(null)}>No price</button> : null}
    </span>
  );
}

function GroupInput({ field, value, onChange, context }: {
  field: Extract<PlayField, { kind: 'group' }>;
  value: unknown;
  onChange: (next: PlayRow | null) => void;
  context: FormContext;
}) {
  if (value === null || value === undefined) {
    return <button className="rpg-secondary-button" type="button" onClick={() => onChange(field.blank())}>Set {field.label.toLowerCase()}</button>;
  }
  const row = value as PlayRow;
  return (
    <div className="rpg-play-group">
      <FieldGrid fields={field.fields} row={row} onChange={onChange} context={context} />
      <button className="rpg-secondary-button" type="button" onClick={() => onChange(null)}>Take {field.label.toLowerCase()} from the lore</button>
    </div>
  );
}

const tagsText = (value: unknown): string => (Array.isArray(value) ? value.join(', ') : '');
const parseTags = (text: string): string[] => text.split(',').map((part) => part.trim()).filter(Boolean);

/** A value written as text. What was typed stays as typed while it means the same (a comma before the next name). */
function ParsedInput({ value, text, parse, onChange, placeholder }: {
  value: unknown;
  text: (value: unknown) => string;
  parse: (typed: string) => unknown;
  onChange: (next: unknown) => void;
  placeholder?: string;
}) {
  const [typed, setTyped] = useState('');
  const shown = text(parse(typed)) === text(value) ? typed : text(value);
  return <input placeholder={placeholder} value={shown} onChange={(event) => {
    setTyped(event.currentTarget.value);
    onChange(parse(event.currentTarget.value));
  }} />;
}

function FieldInput({ field, value, row, onChange, context }: {
  field: PlayField;
  value: unknown;
  row: PlayRow;
  onChange: (next: unknown) => void;
  context: FormContext;
}) {
  switch (field.kind) {
    case 'text':
      return <input value={String(value ?? '')} onChange={(event) => onChange(event.currentTarget.value)} />;
    case 'textarea':
      return <textarea rows={2} value={String(value ?? '')} onChange={(event) => onChange(event.currentTarget.value)} />;
    case 'number':
      return <input max={field.max} min={field.min} step={field.step ?? 1} type="number" value={value === null || value === undefined ? '' : Number(value)} onChange={(event) => onChange(numberOr(event.currentTarget.value, field.nullable))} />;
    case 'select':
      return (
        <select value={value === null || value === undefined ? '' : String(value)} onChange={(event) => onChange(event.currentTarget.value || (field.nullable ? null : ''))}>
          {field.nullable ? <option value="">{field.nullable}</option> : null}
          {field.options.map(([option, label]) => <option key={option} value={option}>{label}</option>)}
        </select>
      );
    case 'ref':
      return <RefSelect field={field} value={value} onChange={onChange} context={context} />;
    case 'refs':
      return <RefsInput field={field} value={value} onChange={onChange} context={context} />;
    case 'tags':
      return <ParsedInput value={value} text={tagsText} parse={parseTags} onChange={onChange} />;
    case 'facts':
      return <ParsedInput placeholder="fact=value, …" value={value} text={factsText} parse={parseFacts} onChange={onChange} />;
    case 'bool':
      return <input checked={value === true} type="checkbox" onChange={(event) => onChange(event.currentTarget.checked)} />;
    case 'price':
      return <PriceInput nullable={field.nullable} value={value} onChange={onChange} coins={context.coins} />;
    case 'lever':
      return <LeverInput value={value} onChange={onChange} context={context} />;
    case 'conduct':
      return <ConductSelect value={value} onChange={onChange} />;
    case 'subject':
      return <SubjectInput kind={row[field.by]} value={value} onChange={onChange} context={context} />;
    case 'group':
      return <GroupInput field={field} value={value} onChange={onChange} context={context} />;
    case 'list':
      return <PlaySectionRows rows={Array.isArray(value) ? value as PlayRow[] : []} spec={field.rows} onChange={onChange} context={context} />;
  }
}

function FieldGrid({ fields, row, onChange, context }: {
  fields: PlayField[];
  row: PlayRow;
  onChange: (next: PlayRow) => void;
  context: FormContext;
}) {
  return (
    <div className="rpg-play-fields">
      {fields.filter((field) => field.shown?.(row) ?? true).map((field) => {
        const wide = field.kind === 'list' || field.kind === 'group' || field.kind === 'textarea';
        const control = <FieldInput field={field} value={field.read ? field.read(row) : row[field.key]} row={row} onChange={(next) => onChange(field.edit ? field.edit(row, next) : { ...row, [field.key]: next })} context={context} />;
        return wide || field.kind === 'price' || field.kind === 'lever' || field.kind === 'refs'
          ? <div className={wide ? 'rpg-play-field is-wide' : 'rpg-play-field'} key={field.key} role="group" aria-label={field.label}><span>{field.label}</span>{control}</div>
          : <label className="rpg-play-field" key={field.key}><span>{field.label}</span>{control}</label>;
      })}
    </div>
  );
}

export function PlaySectionRows({ rows, spec, onChange, context }: {
  rows: PlayRow[];
  spec: PlayRows;
  onChange: (next: PlayRow[]) => void;
  context: FormContext;
}) {
  return (
    <div className="rpg-play-rows">
      {rows.map((row, index) => (
        <details className="rpg-play-row" key={index} open={rows.length <= 3}>
          <summary><strong>{spec.title(row, context.name)}</strong></summary>
          <FieldGrid fields={spec.fields} row={row} onChange={(next) => onChange(rows.map((other, at) => (at === index ? next : other)))} context={context} />
          <button aria-label={`Remove ${spec.title(row, context.name)}`} className="rpg-secondary-button rpg-play-remove" type="button" onClick={() => onChange(rows.filter((_, other) => other !== index))}>Remove</button>
        </details>
      ))}
      {spec.max !== undefined && rows.length >= spec.max ? null : <button className="rpg-secondary-button rpg-play-add" type="button" onClick={() => onChange([...rows, spec.blank(rows)])}>{spec.add}</button>}
    </div>
  );
}
