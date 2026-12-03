import { suits } from './suits.js';
export const deck = suits.flatMap(suit => Array.from({length:6}, (_, i) => Object.freeze({ id:`${suit}-${i+1}`, suit, rank:i+1 })));
export const cardById = new Map(deck.map(card => [card.id, card]));
