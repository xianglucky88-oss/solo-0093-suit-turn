import assert from 'node:assert/strict';
import { createEscrowTable } from '../domain/escrow/table.js';
import { playEscrowCard, playEscrowTrick, replayEscrow, escrowLegalCards } from '../domain/escrow/play.js';
import { validateEscrowRecord, escrowRecord } from '../domain/escrow/record.js';
import { escrowPublicView } from '../domain/escrow/view.js';
import { isEscrowTrick } from '../domain/escrow/rules.js';

const deckOne = {
  hands: [
    ['ember-1', 'leaf-1', 'wave-1', 'ember-5', 'ember-6', 'leaf-4'],
    ['ember-2', 'leaf-2', 'wave-2', 'leaf-5', 'wave-5', 'leaf-6'],
    ['ember-3', 'leaf-3', 'wave-6', 'ember-4', 'wave-3', 'wave-4'],
  ],
  contracts: [[1, 1], [1, 1], [1, 1]],
  openingTrump: 'wave',
};
const tricksOne = [
  ['ember-1', 'ember-2', 'ember-3'],
  ['leaf-1', 'leaf-2', 'leaf-3'],
  ['wave-1', 'wave-2', 'wave-6'],
  ['ember-4', 'ember-5', 'leaf-5'],
  ['ember-6', 'wave-5', 'wave-3'],
  ['leaf-4', 'leaf-6', 'wave-4'],
];

function run(handsSpec, tricks) {
  let table = createEscrowTable(handsSpec);
  for (const cardIds of tricks) table = playEscrowTrick(table, cardIds);
  return table;
}

// 验收一：默认各色截止第六墩，第三墩潮六一并领走前两墩，最终 -2 / 3 / -3。
{
  const table = run(deckOne, tricksOne);
  assert.equal(table.history.length, 6);
  assert.deepEqual(table.history.slice(0, 2).map(t => t.kind), ['escrow', 'escrow']);
  assert.deepEqual(table.history.slice(2).map(t => t.kind), ['normal', 'normal', 'normal', 'normal']);
  // 寄存墩保留原先首攻（A）与主色（潮）
  assert.equal(table.escrows[0].lead, 0);
  assert.equal(table.escrows[0].trump, 'wave');
  assert.equal(table.escrows[1].lead, 0);
  assert.equal(table.escrows[1].trump, 'wave');
  assert.deepEqual(table.escrows.map(e => e.cost), [2, 2]);
  // 第三墩（墩号 3）的潮六领走前两墩，共花 4 点额度
  assert.deepEqual(table.claims.map(c => [c.escrowId, c.trick, c.seat]),
    [['E1', 3, 2], ['E2', 3, 2]]);
  const t3 = table.normalTricks.find(n => n.trick === 3);
  assert.equal(t3.seat, 2);
  assert.equal(t3.card.id, 'wave-6');
  assert.equal(t3.card.rank - table.escrows.reduce((sum, e) => sum + e.cost, 0), 2);
  // C 的上半履约墩为三（普通潮六 + 两寄存墩，均归来源上半）
  assert.deepEqual(table.wins, [[0, 2], [0, 1], [3, 0]]);
  // 普通胜墩不能重复领回已分配的寄存墩：所有寄存墩只出现一次
  assert.equal(new Set(table.claims.map(c => c.escrowId)).size, table.escrows.length);
  assert.deepEqual(table.scores, [-2, 3, -3]);
  // 普通胜墩的实际获胜者和后续首攻照实
  assert.deepEqual(table.normalTricks.map(n => [n.trick, n.seat]),
    [[3, 2], [4, 0], [5, 0], [6, 1]]);
  const leads = table.history.map(t => t.lead);
  assert.deepEqual(leads, [0, 0, 0, 2, 0, 0]);
  console.log('验收一通过 · 寄存/领回/分半成绩', JSON.stringify(table.scores), JSON.stringify(table.wins));
}

// 验收二：只把叶色截止改为第二墩，第二墩不得领回，C 的上半履约墩为二。
{
  const spec = { ...deckOne, deadlines: { ember: 6, wave: 6, leaf: 2 } };
  const table = run(spec, tricksOne);
  assert.equal(table.escrows.length, 2);
  // 叶色寄存墩截止第二墩：任何普通胜墩墩号都大于 2，封盘作废
  const view = escrowPublicView(table);
  const leaf = view.escrows.find(e => e.suit === 'leaf');
  assert.equal(leaf.status, 'void');
  assert.deepEqual(table.claims.map(c => c.escrowId), ['E1']);
  // C 上半只剩第三墩普通胜 + 火色寄存墩，履约墩为二
  assert.equal(table.wins[2][0], 2);
  assert.deepEqual(table.wins, [[0, 2], [0, 1], [2, 0]]);
  console.log('验收二通过 · 叶色截止第二墩封盘', JSON.stringify(table.wins));
}

// 验收三：另一副全牌，叶色截止第三墩，截点归属可被后来的合格胜墩重排。
const deckTwo = {
  hands: [
    ['ember-2', 'leaf-2', 'wave-1', 'ember-6', 'wave-3', 'leaf-1'],
    ['ember-3', 'leaf-3', 'wave-2', 'leaf-5', 'wave-6', 'wave-4'],
    ['ember-4', 'leaf-4', 'wave-5', 'ember-1', 'ember-5', 'leaf-6'],
  ],
  contracts: [[1, 1], [1, 1], [1, 1]],
  openingTrump: 'wave',
  deadlines: { ember: 6, wave: 6, leaf: 3 },
};
const tricksTwo = [
  ['ember-2', 'ember-3', 'ember-4'],
  ['leaf-2', 'leaf-3', 'leaf-4'],
  ['wave-1', 'wave-2', 'wave-5'],
  ['ember-1', 'ember-6', 'leaf-5'],
  ['wave-3', 'wave-6', 'ember-5'],
  ['leaf-6', 'leaf-1', 'wave-4'],
];
{
  const frames = replayEscrow(deckTwo, tricksTwo);
  assert.equal(frames.length, 7);
  // 第三墩一结束：C 只能先领回第一墩（叶色寄存墩无合格胜墩）
  const afterThree = frames[3];
  assert.equal(afterThree.normalTricks.length, 1);
  assert.deepEqual(afterThree.claims.map(c => [c.escrowId, c.trick, c.seat]), [['E1', 3, 2]]);
  assert.equal(afterThree.wins[2][0], 2);
  // 第四墩一结束：改由 A 领第一墩、C 领第二墩（未封盘归属被重排）
  const afterFour = frames[4];
  assert.deepEqual([...afterFour.claims].sort((a, b) => a.escrowId.localeCompare(b.escrowId))
    .map(c => [c.escrowId, c.trick, c.seat]),
    [['E1', 4, 0], ['E2', 3, 2]]);
  // 普通胜墩实际获胜者与后续首攻照实
  const finalTable = frames.at(-1);
  assert.deepEqual(finalTable.normalTricks.map(n => [n.trick, n.seat]),
    [[3, 2], [4, 0], [5, 2], [6, 2]]);
  assert.deepEqual(finalTable.history.map(t => t.lead), [0, 0, 0, 2, 0, 2]);
  assert.equal(finalTable.scores !== null, true);
  // 重放保存：每个截点都能还原寄存、领回与分半成绩
  const record = escrowRecord(deckTwo, tricksTwo);
  const imported = validateEscrowRecord(JSON.parse(JSON.stringify(record)));
  assert.equal(imported.frames.length, frames.length);
  assert.deepEqual(imported.frames.at(-1).claims, finalTable.claims);
  console.log('验收三通过 · 截点重排', JSON.stringify(afterThree.claims), '→', JSON.stringify(afterFour.claims));
}

// 逐张核对：轮到的席位、持牌、跟色，非法动作一律拒绝
{
  let table = createEscrowTable(deckOne);
  // A 必须先出
  assert.throws(() => playEscrowCard(table, 1, 'ember-2'), /还没轮到/);
  // A 手里没有的牌
  assert.throws(() => playEscrowCard(table, 0, 'ember-9'), /没有这张牌/);
  // 火一首攻后，B 有火牌就必须跟火
  table = playEscrowCard(table, 0, 'ember-1');
  assert.deepEqual(escrowLegalCards(table, 1).map(c => c.suit), ['ember']);
  assert.throws(() => playEscrowCard(table, 1, 'leaf-2'), /必须跟色/);
  table = playEscrowCard(table, 1, 'ember-2');
  table = playEscrowCard(table, 2, 'ember-3');
  assert.equal(table.history.at(-1).kind, 'escrow');
  // 坏记录被拒绝
  assert.throws(() => validateEscrowRecord({ version: 2, mode: 'escrow', spec: deckOne, tricks: [['x', 'y', 'z']] }));
  assert.throws(() => validateEscrowRecord({ version: 9, mode: 'escrow', spec: deckOne, tricks: [] }));
  // 缺牌的起手牌被拒绝
  assert.throws(() => createEscrowTable({ ...deckOne, hands: deckOne.hands.map(h => h.slice(0, 5)) }), /各六张/);
  const dup = deckOne.hands.map(h => [...h]);
  dup[1][0] = 'ember-1';
  assert.throws(() => createEscrowTable({ ...deckOne, hands: dup }), /重复/);
  console.log('逐张核对通过 · 席位/持牌/跟色/坏记录拒绝');
}

// 寄存判定纯函数：同色非主且点数相连
{
  const wave = 'wave';
  const mk = (suit, rank) => ({ seat: 0, card: { suit, rank } });
  assert.equal(isEscrowTrick([mk('ember', 1), mk('ember', 2), mk('ember', 3)], wave), true);
  assert.equal(isEscrowTrick([mk('ember', 1), mk('ember', 3), mk('ember', 5)], wave), false);
  assert.equal(isEscrowTrick([mk('wave', 1), mk('wave', 2), mk('wave', 3)], wave), false);
  assert.equal(isEscrowTrick([mk('ember', 1), mk('leaf', 2), mk('ember', 3)], wave), false);
  console.log('寄存判定通过');
}
console.log('全部寄墩赛验收通过');
