import { cardPower, winningPlay } from '../winner.js';
import { halfLength } from '../contract.js';

// 三张牌跟同一非主花色且点数相连（A=1 起，相邻即相连）时，本墩没有赢家，成为寄存墩。
export function isEscrowTrick(cards, trump) {
  if (cards.length !== 3) return false;
  const suit = cards[0].card.suit;
  if (suit === trump) return false;
  if (!cards.every(play => play.card.suit === suit)) return false;
  const ranks = cards.map(play => play.card.rank).sort((a, b) => a - b);
  return ranks[1] === ranks[0] + 1 && ranks[2] === ranks[1] + 1;
}

// 寄存墩的花费是三张居中牌的点数（点数按大小排序后的第二张）。
export function escrowCost(cards) {
  return cards.map(play => play.card.rank).sort((a, b) => a - b)[1];
}

// 同色，或点数奇偶相同，该普通胜墩才具备领回该项的资格。
export function eligibleFor(normal, escrow) {
  return normal.card.suit === escrow.suit || (normal.card.rank % 2) === (escrow.cost % 2);
}

export function escrowWinner(cards, trump) {
  return winningPlay(cards, trump).seat;
}

export function escrowPower(card, lead, trump) {
  return cardPower(card, lead, trump);
}

export function escrowHalf(sourceTrick) {
  return sourceTrick <= halfLength ? 0 : 1;
}
