import type { RpgTitleCard, RpgTitleResponse } from '../api/rpgTitleClient';

/** The one in front and up to four others (opening-screen.md, 1.1). */
const CARDS_SHOWN = 5;

/** The answer's cards. A remembered campaign that isn't among the newest stands with them, in front. */
export function shownCards(answer: RpgTitleResponse | undefined): RpgTitleCard[] {
  const cards = answer?.cards ?? [];
  const remembered = answer?.remembered;
  if (!remembered || cards.some((card) => card.id === remembered.id)) return cards;
  return [remembered, ...cards].slice(0, CARDS_SHOWN);
}
