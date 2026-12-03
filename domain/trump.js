import { suits } from './suits.js';
export function openingTrump(seed) { return suits[seed % suits.length]; }
export function nextTrump(winner) { return winner.card.suit; }
