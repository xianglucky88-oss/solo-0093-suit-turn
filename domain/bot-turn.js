import { legalCards } from './legal-cards.js';
import { cardPower, winningPlay } from './winner.js';
import { currentHalf } from './table-state.js';
import { playCard } from './tricks.js';
export function chooseCard(table) {
  const { seat, trick, trump } = table;
  const cards = legalCards(table.hands[seat],trick);
  const lead = trick[0]?.card.suit;
  const half = currentHalf(table);
  const stillNeedsWin = table.wins[seat][half] < table.contracts[seat][half];
  const power = card => cardPower(card, lead ?? card.suit, trump);
  const sorted = [...cards].sort((a,b) => power(a) - power(b) || a.id.localeCompare(b.id));
  const currentWinner = trick.length ? power(winningPlay(trick,trump).card) : 0;
  const winning = sorted.filter(card => power(card) > currentWinner);
  if (!stillNeedsWin) return sorted.find(card => power(card) <= currentWinner) ?? sorted[0];
  return trick.length === 2 && winning.length ? winning[0] : sorted.at(-1);
}
export function playBots(table) {
  const ids = [];
  while (!table.scores && table.seat !== 0) {
    const { id } = chooseCard(table);
    ids.push(id);
    table = playCard(table,id);
  }
  return { table, ids };
}
