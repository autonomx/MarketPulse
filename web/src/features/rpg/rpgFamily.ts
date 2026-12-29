import { recordsOf, recordValue, textOf, textsOf } from './rpgUiRecords';

/** The hero's household and the family acts open now (docs/rpg/design/family.md, sections 12 and 17). */
export interface RpgFamilyCardPreview {
  home?: { place: string; keeper?: string };
  children: Array<{ name: string; stage: string; care?: string; unnamed?: boolean }>;
  /** The hero's own kin, by branch, the hero's own and those met. */
  tree: Partial<Record<'parents' | 'siblings' | 'partner' | 'children', string[]>>;
  bond?: string;
  carers: string[];
  requests: string[];
  feuds: string[];
  /** Each a label and the command it sends. */
  acts: Array<{ label: string; command: string }>;
}


/** The campaign view's ``family_card`` as the World panel shows it; undefined for a hero with no household or kin. */
export function buildFamilyCard(session: Record<string, unknown> | undefined): RpgFamilyCardPreview | undefined {
  const card = recordValue(session?.family_card);
  if (!card) return undefined;
  const home = recordValue(card.home);
  const tree = recordValue(card.tree) ?? {};
  const branches = (['parents', 'siblings', 'partner', 'children'] as const)
    .flatMap((branch) => (textsOf(tree[branch]).length ? [[branch, textsOf(tree[branch])] as const] : []));
  return {
    ...(home ? { home: { place: textOf(home.place), ...(textOf(home.keeper) ? { keeper: textOf(home.keeper) } : {}) } } : {}),
    children: recordsOf(card.children).map((row) => ({
      name: textOf(row.name), stage: textOf(row.stage), ...(textOf(row.care) ? { care: textOf(row.care) } : {}),
      ...(row.unnamed === true ? { unnamed: true } : {}),
    })),
    tree: Object.fromEntries(branches),
    ...(textOf(card.bond) ? { bond: textOf(card.bond) } : {}),
    carers: textsOf(card.carers),
    requests: textsOf(card.requests),
    feuds: textsOf(card.feuds),
    acts: recordsOf(card.acts).map((row) => ({ label: textOf(row.label), command: textOf(row.command) })).filter((row) => row.label && row.command),
  };
}
