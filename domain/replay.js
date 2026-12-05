import { createTable } from './table-state.js';
import { playMove } from './moves.js';
import { isPairMove } from './merge.js';

export function replay(seed, goals, moves, options = {}) {
  if (!Array.isArray(moves)) throw new Error('回顾录像的出牌序列必须是数组');
  const hasMergeMove = moves.some(isPairMove);
  const merge = options.merge ?? hasMergeMove;
  const frames = [createTable(seed, goals, {
    merge,
    hands: options.hands,
    contracts: options.contracts,
    trump: options.trump,
  })];
  for (const move of moves) frames.push(playMove(frames.at(-1), move));
  return frames;
}

function recordOptions(value) {
  return {
    merge: value.mode === 'merge' || value.merge === true || value.variant === 'merge'
      || (Array.isArray(value.moves) && value.moves.some(isPairMove)),
    hands: value.hands,
    contracts: value.contracts,
    trump: value.trump,
  };
}

export function validateRecord(value) {
  if (!value || typeof value !== 'object' || (value.version !== 1 && value.version !== 2)) {
    throw new Error('回顾文件格式有误');
  }
  if (!Array.isArray(value.moves) || value.moves.length > 18) {
    throw new Error('回顾文件格式有误');
  }
  return replay(value.seed ?? null, value.goals, value.moves, recordOptions(value));
}
