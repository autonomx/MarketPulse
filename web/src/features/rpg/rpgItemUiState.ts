import type { RpgInventoryItemPreview, RpgItemCard } from './rpgUiTypes';

export type RpgItemUiActionKind = 'use' | 'equip' | 'unequip' | 'drop' | 'sell' | 'hand' | 'improve' | 'take_apart' | 'read';

/** A pack action taken from the item panel: a loadout turn (use, equip, take off, drop), a typed turn (sell), or an act
 *  of a trade, which sends the card the game put on the thing (professions.md, 10.3). */
export type RpgItemUiActionMode = 'loadout' | 'turn' | 'card';

export interface RpgItemUiAction {
  id: string;
  kind: RpgItemUiActionKind;
  label: string;
  detail: string;
  mode: RpgItemUiActionMode;
  command: string;
  payload: Record<string, unknown>;
  disabled?: boolean;
}

export interface RpgItemDetailPreview {
  itemName: string;
  icon: string;
  countLabel: string;
  summary: string;
  status: string;
  category?: string;
  size?: string;
  /** What the rules say of it: its rarity, numbers, properties, use and how it compares (gear-and-items.md 9). */
  card?: RpgItemCard;
}

interface BuildSelectedItemActionsInput {
  item?: RpgInventoryItemPreview;
  selectedSessionId?: string | null;
  /** The members with the hero, who can be handed a thing to wear or wield (party.md, 5). */
  members?: Array<{ npcId: string; name: string }>;
}

const ACTIONS: Record<RpgItemUiActionKind, { label: string; detail: (name: string) => string }> = {
  use: { label: 'Use', detail: (name) => `Use the ${name}.` },
  equip: { label: 'Equip', detail: (name) => `Wear or wield the ${name}.` },
  unequip: { label: 'Unequip', detail: (name) => `Put the ${name} away; it stays in your inventory.` },
  drop: { label: 'Drop', detail: (name) => `Put the ${name} down here.` },
  sell: { label: 'Sell', detail: (name) => `Offer the ${name} to someone here who buys.` },
  read: { label: 'Read', detail: (name) => `Read what is written on the ${name}.` },
  improve: { label: 'Improve', detail: (name) => `Make the ${name} a tier better at a station, with your own hands.` },
  take_apart: { label: 'Take apart', detail: (name) => `Take the ${name} apart at a station, for what it is made of.` },
  hand: { label: 'Hand over', detail: (name) => `Hand the ${name} to a companion to wear or wield; it stays yours.` },
};

// Reading and the acts of a trade: offered only with the card the game put on the thing.
const CARD_ACTIONS: ReadonlySet<RpgItemUiActionKind> = new Set(['read', 'improve', 'take_apart']);

// What takes a thing out of the hero's hands, and its words with it.
const PARTS_WITH_IT: ReadonlySet<RpgItemUiActionKind> = new Set(['drop', 'sell', 'take_apart']);

// A preview item, with no game to ask: what any carried thing may offer.
const PREVIEW_ACTIONS: RpgItemUiActionKind[] = ['use', 'equip', 'drop', 'sell'];

function isActionKind(value: string): value is RpgItemUiActionKind {
  return value in ACTIONS;
}

/** The actions the game offers for the selected item, in its order; each is a turn. */
export function buildSelectedItemActions({ item, selectedSessionId, members = [] }: BuildSelectedItemActionsInput): RpgItemUiAction[] {
  if (!item) {
    return [];
  }
  const name = item.label;
  const kinds = item.actions ? item.actions.filter(isActionKind).filter((kind) => kind !== 'hand' && (!CARD_ACTIONS.has(kind) || item.turnCards?.[kind])) : PREVIEW_ACTIONS;
  const detailOf = (kind: RpgItemUiActionKind) => `${ACTIONS[kind].detail(name)}${item.unread && PARTS_WITH_IT.has(kind) ? ' You haven\'t read it.' : ''}`;
  // A thing the hero can wear or wield can be handed to a member instead (party.md, 5); the rules say if it fits.
  const wearable = kinds.includes('equip') || kinds.includes('unequip');
  const handed: RpgItemUiAction[] = wearable ? members.map((member) => ({
    id: `hand:${member.npcId}:${name}`,
    kind: 'hand',
    label: `Hand to ${member.name}`,
    detail: `Hand the ${name} to ${member.name} to wear or wield; it stays yours.`,
    mode: 'loadout',
    command: `Hand the ${name} to ${member.name}`,
    payload: { action: 'hand', item_name: name, target: member.npcId },
    disabled: !selectedSessionId,
  })) : [];
  return [...kinds.map((kind): RpgItemUiAction => {
    const played = item.turnCards?.[kind];
    if (played) {
      return {
        id: `${kind}:${item.itemId ?? name}`, kind, label: ACTIONS[kind].label, detail: detailOf(kind),
        mode: 'card', command: played.command, payload: played.card, disabled: !selectedSessionId,
      };
    }
    return {
    id: `${kind}:${name}`,
    kind,
    label: ACTIONS[kind].label,
    detail: detailOf(kind),
    mode: kind === 'sell' ? 'turn' : 'loadout',
    command: kind === 'sell' ? `I sell the ${name}.` : `${ACTIONS[kind].label} ${name}`,
    payload: kind === 'sell' ? {} : { action: kind, item_name: name },
    disabled: !selectedSessionId,
    };
  }), ...handed];
}

/** What the world says of the selected item: its description, its kind, and whether it is worn. */
export function buildItemDetailPreview(item: RpgInventoryItemPreview | undefined,
  { writing = false }: { writing?: boolean } = {}): RpgItemDetailPreview | undefined {
  if (!item) {
    return undefined;
  }
  return {
    itemName: item.label,
    icon: item.icon,
    countLabel: `${item.count || '1'} carried`,
    summary: item.description ? `${item.description[0].toUpperCase()}${item.description.slice(1)}.`.replace(/\.\.$/, '.')
      : writing ? 'Writing a description…' : 'Nothing more is known of it.',
    status: item.worn ? 'Worn' : 'Carried',
    category: item.card?.kind ?? item.category,
    ...(item.size ? { size: item.size } : {}),
    ...(item.card ? { card: item.card } : {}),
  };
}
