import { playCard } from './tricks.js';
import { isPairMove, playMergePair } from './merge.js';

export function playMove(table, move) {
  return isPairMove(move) ? playMergePair(table, move) : playCard(table, move);
}
