import { handCards } from './hands.js';
export function botContract(hand) {
  const power = handCards(hand).filter(card => card.rank >= 4).length;
  return [Math.min(2,Math.floor(power / 2)), Math.min(2,Math.ceil(power / 2))];
}
