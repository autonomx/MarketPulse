/** A sum in copper as the play screen says it: "1 gold, 2 silver", "8 copper" (rules/economy/trade.coins). */
export function coins(copper: number): string {
  const parts = [[Math.floor(copper / 100), 'gold'], [Math.floor(copper / 10) % 10, 'silver'], [copper % 10, 'copper']] as const;
  return parts.filter(([amount]) => amount).map(([amount, coin]) => `${amount} ${coin}`).join(', ') || 'nothing';
}
