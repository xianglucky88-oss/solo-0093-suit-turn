import assert from 'node:assert/strict';
import { replay, validateRecord } from '../domain/replay.js';
import { createTable } from '../domain/table-state.js';
import { playCard } from '../domain/tricks.js';
import { chooseCard } from '../domain/bot-turn.js';
import { playMergePair, chooseMergePair } from '../domain/merge.js';
import { playBots } from '../domain/bot-turn.js';

const hands = [
  ['leaf-1', 'ember-5', 'wave-2', 'wave-4', 'ember-4', 'leaf-4'],
  ['leaf-2', 'ember-2', 'wave-5', 'ember-6', 'leaf-5', 'leaf-6'],
  ['leaf-3', 'ember-1', 'wave-1', 'wave-3', 'wave-6', 'ember-3'],
];
const goals = [1, 1];
const contracts = [[1, 1], [2, 2], [0, 1]];
const options = { hands, contracts, trump: 'ember', merge: true };
const openingMoves = [
  'leaf-1', 'leaf-2', 'leaf-3',
  'ember-1', 'ember-5', 'ember-2',
];
const leaderPair = ['wave-2', 'wave-4'];
const canonicalSecondPair = ['wave-5', 'ember-6'];
const canonicalThirdPair = ['wave-1', 'wave-6'];
const closingMoves = [
  'leaf-5', 'ember-3', 'leaf-4',
  'wave-3', 'ember-4', 'leaf-6',
];
const canonicalMoves = [
  ...openingMoves,
  leaderPair, canonicalSecondPair, canonicalThirdPair,
  ...closingMoves,
];

const canonicalFrames = replay(null, goals, canonicalMoves, options);
const canonical = canonicalFrames.at(-1);
assert.equal(canonical.history.length, 6);
assert.deepEqual(canonical.wins, [[1, 1], [1, 1], [1, 1]]);
assert.deepEqual(canonical.scores, [10, -2, 4]);
assert.equal(canonical.history[2].kind, 'merge-column');
assert.equal(canonical.history[2].column, 0);
assert.equal(canonical.history[2].winner, 1);
assert.equal(canonical.history[3].column, 1);
assert.equal(canonical.history[3].winner, 1);
assert.equal(canonical.seat, 0); // 第六墩由甲的火四赢下
assert.equal(canonical.trump, 'ember');
assert.equal(canonical.history[2].trump, 'ember');
assert.equal(canonical.history[3].nextTrump, 'ember');
console.log('通过 · 验收并墩完整录像与得分', canonical.scores);

const record = { version: 2, mode: 'merge', goals, hands, contracts, trump: 'ember', moves: canonicalMoves };
const recordFrames = validateRecord(record);
assert.deepEqual(recordFrames.at(-1), canonical);
console.log('通过 · 完整起手牌录像可复核');

const swappedMoves = [
  ...openingMoves,
  leaderPair,
  ['ember-6', 'wave-5'],
  canonicalThirdPair,
];
const swapped = replay(null, goals, swappedMoves, options).at(-1);
assert.equal(swapped.history[2].winner, 1);
assert.equal(swapped.history[3].winner, 2);
assert.equal(swapped.seat, 2);
assert.equal(swapped.trump, 'wave');
assert.deepEqual(swapped.wins, [[1, 0], [1, 0], [1, 1]]);
console.log('通过 · 同首门单色时两种配对分配均合法', { fourthWinner: swapped.history[3].winner, trump: swapped.trump });

const afterLeader = replay(null, goals, [...openingMoves, leaderPair], options).at(-1);
const snapshot = JSON.parse(JSON.stringify(afterLeader));
assert.throws(
  () => playMergePair(afterLeader, ['ember-6', 'leaf-5']),
  /最大跟中列数/,
);
assert.deepEqual(afterLeader, snapshot);
assert.deepEqual(afterLeader.hands[1], ['wave-5', 'ember-6', 'leaf-5', 'leaf-6']);
assert.equal(afterLeader.merge.columns[0].length, 1);
assert.equal(afterLeader.merge.columns[1].length, 1);
assert.equal(afterLeader.merge.actions.length, 1);
const afterCanonicalSecond = playMergePair(afterLeader, canonicalSecondPair);
assert.equal(afterCanonicalSecond.merge.columns[0].length, 2);
assert.equal(afterCanonicalSecond.hands[1].length, 2);
console.log('通过 · 错误配对整次拒收且不产生半次动作');

const boundary = replay(null, goals, openingMoves, options).at(-1);
assert.equal(boundary.seat, 0);
assert.deepEqual(chooseMergePair(boundary), ['ember-4', 'wave-2']);
assert.deepEqual(chooseMergePair(afterLeader), ['wave-5', 'leaf-5']);
assert.deepEqual(chooseMergePair(afterCanonicalSecond), ['wave-1', 'wave-3']);
const humanLed = playMergePair(boundary, leaderPair);
const botRun = playBots(humanLed);
assert.deepEqual(botRun.actions, [['wave-5', 'leaf-5'], ['wave-1', 'wave-3']]);
assert.equal(botRun.table.merge, null);
assert.equal(botRun.table.history.length, 4);
console.log('通过 · 电脑并墩按点数和与牌组顺序选对');

let oldTable = createTable(718, [1, 1]);
const oldMoves = [];
while (!oldTable.scores) {
  const { id } = chooseCard(oldTable);
  oldMoves.push(id);
  oldTable = playCard(oldTable, id);
}
const oldFrames = validateRecord({ version: 1, seed: 718, goals: [1, 1], moves: oldMoves });
assert.deepEqual(oldFrames.at(-1), oldTable);
assert.equal(oldFrames.at(-1).history.length, 6);
console.log('通过 · 普通赛 v1 旧录像照常读取');

console.log('全部并墩验收通过');
