import { createTable } from './table-state.js';
import { playCard } from './tricks.js';
export function replay(seed,goals,moves) {
  const frames=[createTable(seed,goals)];
  for (const move of moves) frames.push(playCard(frames.at(-1),move));
  return frames;
}
export function validateRecord(value) {
  if ((value?.version !== 1 && value?.version !== 2) || !Array.isArray(value.moves) || value.moves.length > 18) {
    throw new Error('回顾文件格式有误');
  }
  return replay(value.seed,value.goals,value.moves);
}
