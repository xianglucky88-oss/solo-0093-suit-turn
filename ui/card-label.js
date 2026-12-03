import { suitNames } from '../domain/suits.js';
export function cardLabel(card) { return `${suitNames[card.suit]} ${card.rank}`; }
