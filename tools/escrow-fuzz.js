// 随机生成合法全牌牌局，压测寄墩引擎的不变量（不依赖题给固定牌例）。
import assert from 'node:assert/strict';
import { deck } from '../domain/deck.js';
import { createEscrowTable } from '../domain/escrow/table.js';
import { playEscrowCard, escrowLegalCards } from '../domain/escrow/play.js';

function shuffled(seed) {
  const pool = deck.map(card => card.id);
  let state = seed >>> 0;
  const rand = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

for (let seed = 1; seed <= 400; seed += 1) {
  const cards = shuffled(seed * 7919 + 13);
  const hands = [0, 1, 2].map(seat => cards.filter((_, i) => i % 3 === seat));
  const deadlinePick = [2, 3, 4, 5, 6][seed % 5];
  const spec = {
    hands,
    contracts: [[1, 1], [1, 1], [1, 1]],
    openingTrump: ['ember', 'wave', 'leaf'][seed % 3],
    deadlines: { ember: 6, wave: 6, leaf: deadlinePick },
  };
  let table = createEscrowTable(spec);
  while (!table.scores) {
    const legal = escrowLegalCards(table, table.seat);
    // 轮流取不同合法牌，覆盖各种跟色/垫牌选择
    const card = legal[seed % legal.length];
    table = playEscrowCard(table, table.seat, card.id);
  }

  // 不变量 1：六墩、手牌清空
  assert.equal(table.history.length, 6);
  assert(table.hands.every(hand => hand.length === 0));

  // 不变量 2：每个寄存墩至多被领一次，且领回胜墩满足资格、截止与足额
  const byTrick = new Map(table.normalTricks.map(win => [win.trick, win]));
  const usedCapacity = new Map();
  for (const claim of table.claims) {
    const escrow = table.escrows.find(e => e.id === claim.escrowId);
    const win = byTrick.get(claim.trick);
    assert(win, '领回必须挂在普通胜墩上');
    assert(win.trick > escrow.sourceTrick, '只可由更晚的普通胜墩领回');
    assert(win.trick <= table.deadlines[escrow.suit], '超过截止墩号不可领回');
    const parityOk = (win.card.rank % 2) === (escrow.cost % 2);
    assert(win.card.suit === escrow.suit || parityOk, '须同色或同奇偶');
    usedCapacity.set(win.trick, (usedCapacity.get(win.trick) ?? 0) + escrow.cost);
  }
  for (const [trick, spent] of usedCapacity) {
    assert(spent <= byTrick.get(trick).card.rank, '胜墩额度不可超额');
  }
  // 不变量 3：寄存墩不重复领回
  assert.equal(new Set(table.claims.map(c => c.escrowId)).size, table.claims.length);

  // 不变量 4：截止已过仍未领回的寄存墩确实作废且不在 claims
  const latest = table.history.length;
  for (const escrow of table.escrows) {
    const claimed = table.claims.some(c => c.escrowId === escrow.id);
    if (table.deadlines[escrow.suit] < latest) {
      const anyEligible = table.normalTricks.some(win => win.trick <= table.deadlines[escrow.suit]
        && (win.card.suit === escrow.suit || (win.card.rank % 2) === (escrow.cost % 2))
        && win.card.rank >= escrow.cost);
      if (!anyEligible) assert(!claimed, '无合格胜墩时不应被领回');
    }
  }

  // 不变量 5：wins 总和 = 普通胜墩数 + 已领回寄存墩数，且与计分自洽
  const totalWins = table.wins.flat().reduce((a, b) => a + b, 0);
  assert.equal(totalWins, table.normalTricks.length + table.claims.length);
  const recomputed = table.contracts.map((goals, seat) => goals.reduce((sum, goal, half) => {
    const actual = table.wins[seat][half];
    return sum + actual + (actual === goal ? 4 : -2 * Math.abs(actual - goal));
  }, 0));
  assert.deepEqual(recomputed, table.scores);
}
console.log('随机压测通过 · 400 个合法牌局的领回不变量与计分自洽');
