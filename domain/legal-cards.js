import { handCards } from './hands.js';
export function legalCards(hand, trick) {
  const available = handCards(hand);
  const lead = trick[0]?.card.suit;
  const follow = available.filter(card => card.suit === lead);
  return follow.length ? follow : available;
}
