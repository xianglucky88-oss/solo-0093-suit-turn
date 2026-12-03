import { cardById } from './deck.js';
export function handCards(hand) { return hand.map(id => cardById.get(id)); }
export function removeCard(hands, seat, id) {
  return hands.map((hand,i) => i === seat ? hand.filter(item => item !== id) : hand);
}
