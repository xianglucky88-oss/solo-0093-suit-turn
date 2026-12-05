import { cardById } from './deck.js';
export function handCards(hand) { return hand.map(id => cardById.get(id)); }
export function removeCard(hands, seat, id) {
  return hands.map((hand,i) => i === seat ? hand.filter(item => item !== id) : hand);
}
export function normalizeStartingHands(hands) {
  if (!Array.isArray(hands) || hands.length !== 3) {
    throw new Error('完整起手牌必须是三席各六张');
  }
  const normalized = hands.map(hand => {
    if (!Array.isArray(hand) || hand.length !== 6) throw new Error('每席必须有六张手牌');
    return [...hand];
  });
  const ids = normalized.flat();
  if (ids.some(id => typeof id !== 'string' || !cardById.has(id))) {
    throw new Error('起手牌包含牌组中不存在的牌');
  }
  if (new Set(ids).size !== ids.length) throw new Error('完整起手牌不能重复使用同一张牌');
  return normalized;
}
