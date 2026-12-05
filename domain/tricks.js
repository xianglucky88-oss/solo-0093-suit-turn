import { legalCards } from './legal-cards.js';
import { removeCard } from './hands.js';
import { nextSeat, seatNames } from './turn.js';
import { winningPlay } from './winner.js';
import { nextTrump } from './trump.js';
import { currentHalf } from './table-state.js';
import { addWin } from './summary.js';
import { scoreContracts } from './scoring.js';
import { beginMerge } from './merge.js';
export function playCard(table, id) {
  if (table.scores) throw new Error('这一局已经结约');
  if (table.merge) throw new Error('并墩进行中，请一次提交两张牌的有序配对');
  const seat = table.seat;
  const card = legalCards(table.hands[seat],table.trick).find(candidate => candidate.id === id);
  if (!card) throw new Error('必须出自己手中的合法跟色牌');
  const cards = [...table.trick,{ seat, card }];
  const next = { ...table, hands:removeCard(table.hands,seat,id) };
  if (cards.length < seatNames.length) return { ...next, trick:cards, seat:nextSeat(seat) };
  const winner = winningPlay(cards,table.trump);
  const history = [...table.history,{ cards, winner:winner.seat, trump:table.trump, nextTrump:nextTrump(winner) }];
  const wins = addWin(table.wins,winner.seat,currentHalf(table));
  const completed = { ...next, history, wins, seat:winner.seat, trick:[], trump:nextTrump(winner),
    scores:next.hands.every(hand => hand.length === 0) ? scoreContracts(table.contracts,wins) : null };
  return beginMerge(completed);
}
