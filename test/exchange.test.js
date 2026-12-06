import test from 'node:test';
import assert from 'node:assert/strict';
import { createCells } from '../domain/cells.js';
import { resolveCellExchange } from '../domain/exchange.js';
import { redeemCells } from '../domain/redemption.js';
import { scoreCellHalf, scoreLockedHalf } from '../domain/cell-scoring.js';
import { createTable } from '../domain/table-state.js';
import { createHalfCells, createBotExchangeReports } from '../domain/bot-exchange.js';
import { startRound, playerMove, confirmExchange, enterSecondHalf } from '../ui/round.js';
import { chooseCard } from '../domain/bot-turn.js';

function makeTrick(winner, suit, number = 1) {
  return {
    winner,
    nextTrump: suit,
    trickNumber: number,
    cards: [0, 1, 2].map(seat => ({
      seat,
      card: { id: `${suit}-card-${seat}-${number}`, suit, rank: 1 + seat },
    })),
  };
}

test('开局格数等于下半场承诺，格条件支持通用与花色限定', () => {
  const cells = createCells(
    [[0, 1], [1, 2], [2, 0]],
    [null, ['leaf', 'wave'], []],
  );
  assert.equal(cells.length, 3);
  assert.deepEqual(cells.map(cell => [cell.id, cell.initialOwner, cell.suit]), [
    ['cell-0-1', 0, null],
    ['cell-1-1', 1, 'leaf'],
    ['cell-1-2', 1, 'wave'],
  ]);
  assert.throws(() => createCells([[0, 4], [0, 0], [0, 0]]));
});

test('配签必须同格、双方席位和整数报价一致', () => {
  const cells = [
    { id: 'c0', initialOwner: 0, owner: 0, suit: null },
    { id: 'c1', initialOwner: 1, owner: 1, suit: 'leaf' },
  ];
  const reports = [
    {
      seat: 0,
      outgoing: [{ cellId: 'c0', price: 2, acceptSeats: [1] }],
      incoming: [{ cellId: 'c1', price: 3, acceptSeats: [1] }],
    },
    {
      seat: 1,
      outgoing: [{ cellId: 'c1', price: 3, acceptSeats: [0] }],
      incoming: [{ cellId: 'c0', price: 2, acceptSeats: [0] }],
    },
    { seat: 2 },
  ];
  const result = resolveCellExchange({ cells, reports });
  assert.equal(result.objective.tradedCells, 2);
  assert.equal(result.objective.priceSum, 5);
  assert.deepEqual(
    result.transfers.map(t => [t.cellId, t.fromSeat, t.toSeat, t.price]),
    [['c0', 0, 1, 2], ['c1', 1, 0, 3]],
  );
  assert.deepEqual(result.ownership, [1, 1, 0]);
  assert.ok(result.transfers.every(t => t.sellerQuoteId && t.buyerQuoteId));
});

test('报价不一致或对席不被接受时不能配签', () => {
  const cells = [{ id: 'c0', initialOwner: 0, owner: 0, suit: null }];
  const priceMismatch = resolveCellExchange({
    cells,
    reports: [
      { seat: 0, outgoing: [{ cellId: 'c0', price: 2, acceptSeats: [1] }] },
      { seat: 1, incoming: [{ cellId: 'c0', price: 3, acceptSeats: [0] }] },
      { seat: 2 },
    ],
  });
  assert.equal(priceMismatch.transfers.length, 0);

  const counterpartMismatch = resolveCellExchange({
    cells,
    reports: [
      { seat: 0, outgoing: [{ cellId: 'c0', price: 2, acceptSeats: [2] }] },
      { seat: 1, incoming: [{ cellId: 'c0', price: 2, acceptSeats: [0] }] },
      { seat: 2 },
    ],
  });
  assert.equal(counterpartMismatch.transfers.length, 0);
});

test('同一格的多个报价只实现一份，并按席位和提案顺序择优', () => {
  const cells = [{ id: 'c0', initialOwner: 0, owner: 0, suit: null }];
  const reports = [
    { seat: 0, outgoing: [{ id: 'seller', cellId: 'c0', price: 2, acceptSeats: [1, 2] }] },
    { seat: 1, incoming: [{ id: 'buyer-1', cellId: 'c0', price: 2, acceptSeats: [0] }] },
    { seat: 2, incoming: [{ id: 'buyer-2', cellId: 'c0', price: 2, acceptSeats: [0] }] },
  ];
  const result = resolveCellExchange({ cells, reports });
  assert.equal(result.transfers.length, 1);
  assert.equal(result.transfers[0].toSeat, 1);
  assert.equal(result.candidates.length, 2);
  assert.equal(result.candidates.filter(candidate => candidate.selected).length, 1);

  const reversedOrder = resolveCellExchange({ cells, reports, seatOrder: [2, 1, 0] });
  assert.equal(reversedOrder.transfers[0].toSeat, 2);
});

test('优化顺序是成交格数、报价总和、更早报价', () => {
  const countWins = resolveCellExchange({
    cells: [
      { id: 'a', initialOwner: 0, owner: 0 },
      { id: 'b', initialOwner: 1, owner: 1 },
    ],
    reports: [
      {
        seat: 0,
        outgoing: [{ cellId: 'a', price: 100, acceptSeats: [1] }],
        incoming: [{ cellId: 'b', price: 1, acceptSeats: [1] }],
      },
      {
        seat: 1,
        outgoing: [{ cellId: 'b', price: 1, acceptSeats: [0] }],
        incoming: [{ cellId: 'a', price: 100, acceptSeats: [0] }],
      },
      { seat: 2 },
    ],
  });
  assert.equal(countWins.objective.tradedCells, 2);
  assert.equal(countWins.objective.priceSum, 101);

  const priceWinsOnEqualCount = resolveCellExchange({
    cells: [{ id: 'a', initialOwner: 0, owner: 0 }],
    reports: [
      { seat: 0, outgoing: [{ cellId: 'a', price: 3, acceptSeats: [1, 2] }] },
      { seat: 1, incoming: [{ cellId: 'a', price: 3, acceptSeats: [0] }] },
      { seat: 2, incoming: [{ cellId: 'a', price: 2, acceptSeats: [0] }] },
    ],
  });
  assert.equal(priceWinsOnEqualCount.transfers[0].toSeat, 1);
  assert.equal(priceWinsOnEqualCount.objective.priceSum, 3);
});

test('转签后任何席位最多持有三格', () => {
  const cells = [0, 1, 2, 3].map(index => ({
    id: `c${index}`, initialOwner: 0, owner: 0, suit: null, sequence: index,
  }));
  const reports = [
    {
      seat: 0,
      outgoing: cells.map(cell => ({ id: `s-${cell.id}`, cellId: cell.id, price: 1, acceptSeats: [1] })),
    },
    {
      seat: 1,
      incoming: cells.map(cell => ({ id: `b-${cell.id}`, cellId: cell.id, price: 1, acceptSeats: [0] })),
    },
    { seat: 2 },
  ];
  const result = resolveCellExchange({ cells, reports });
  assert.equal(result.objective.tradedCells, 3);
  assert.deepEqual(result.transfers.map(t => t.cellId), ['c0', 'c1', 'c2']);
  assert.deepEqual(result.ownership, [1, 3, 0]);
  assert.ok(result.ownership.every(count => count <= 3));
});

test('最大兑现匹配优先满足花色限定格，通用格不抢占关键墩', () => {
  const cells = [
    { id: 'restricted-leaf', owner: 0, suit: 'leaf', sequence: 0 },
    { id: 'generic', owner: 0, suit: null, sequence: 1 },
  ];

  const leafThenWave = redeemCells(cells, [makeTrick(0, 'leaf', 4), makeTrick(0, 'wave', 5)]);
  assert.equal(leafThenWave.maximumRedeemed, 2);
  assert.deepEqual(
    leafThenWave.redemptions.map(r => [r.cellId, r.trickNumber]),
    [['restricted-leaf', 4], ['generic', 5]],
  );

  const waveThenLeaf = redeemCells(cells, [makeTrick(0, 'wave', 4), makeTrick(0, 'leaf', 5)]);
  assert.deepEqual(
    waveThenLeaf.redemptions.map(r => [r.cellId, r.trickNumber]),
    [['generic', 4], ['restricted-leaf', 5]],
  );

  const onlyLeaf = redeemCells(cells, [makeTrick(0, 'leaf', 4)]);
  assert.equal(onlyLeaf.maximumRedeemed, 1);
  assert.equal(onlyLeaf.redemptions[0].cellId, 'restricted-leaf');
});

test('格约计分与原通用契约公式一致，并正确计算限定错配罚分', () => {
  const genericCells = createCells([[1, 1], [0, 0], [0, 0]]);
  const perfect = scoreCellHalf({
    cells: genericCells,
    tricks: [makeTrick(0, 'leaf', 4)],
    wins: [[0, 1], [0, 0], [0, 0]],
  });
  assert.equal(perfect.scores[0], 5);
  assert.equal(perfect.seats[0].bonus, 4);
  assert.equal(perfect.seats[0].exactAndAllRedeemed, true);

  const emptyContract = scoreCellHalf({
    cells: createCells([[0, 0], [0, 0], [0, 0]]),
    tricks: [],
    wins: [[0, 0], [0, 0], [0, 0]],
  });
  assert.deepEqual(emptyContract.scores, [4, 4, 4]);

  const restrictedCells = [0, 1, 2].map(index => ({
    id: `leaf-cell-${index}`, owner: 0, suit: 'leaf', sequence: index,
  }));
  const mismatch = scoreCellHalf({
    cells: restrictedCells,
    tricks: [makeTrick(0, 'leaf', 4), makeTrick(0, 'wave', 5), makeTrick(0, 'wave', 6)],
    wins: [[0, 3], [0, 0], [0, 0]],
  });
  const seat0 = mismatch.seats[0];
  assert.equal(seat0.redeemedCount, 1);
  assert.equal(seat0.unredeemedCells, 2);
  assert.equal(seat0.unmatchedWins, 2);
  assert.equal(seat0.score, -5);
});

test('上半场分数在第三墩后锁定', () => {
  const scores = scoreLockedHalf(
    [[1, 1], [2, 2], [0, 0]],
    [[0, 0], [2, 0], [0, 0]],
    0,
  );
  assert.deepEqual(scores, [-2, 6, 4]);
});

test('默认牌种的完整界面流程可完成交换、逐墩兑现和审计总分', () => {
  const table = createTable(718, [1, 1]);
  const cells = createHalfCells(table);
  assert.equal(cells.length, 4);
  const botReports = createBotExchangeReports({ cells });
  assert.equal(botReports.length, 2);

  let round = startRound({ seed: 718, goals: [1, 1] });
  for (let i = 0; i < 3 && round.phase === 'first'; i += 1) {
    const { id } = chooseCard(round.table);
    round = playerMove(round, id);
  }
  assert.equal(round.phase, 'exchange');
  assert.deepEqual(round.firstHalfScores, [-2, 5, 6]);

  const draft = structuredClone(round.exchange.draft);
  draft.incoming.forEach(row => { row.request = true; });
  round = confirmExchange(round, draft);
  assert.equal(round.phase, 'exchange-result');
  assert.equal(round.exchange.result.objective.tradedCells, 4);
  assert.deepEqual(round.exchange.result.ownership, [3, 1, 0]);

  round = enterSecondHalf(round);
  let guard = 0;
  while (round.phase !== 'finished' && guard < 10) {
    const { id } = chooseCard(round.table);
    round = playerMove(round, id);
    guard += 1;
  }

  assert.equal(round.phase, 'finished');
  assert.equal(round.moves.length, 18);
  assert.deepEqual(round.cellSettlement.scores, [-6, -2, -3]);
  assert.deepEqual(round.table.scores, [-8, 3, 3]);

  for (const seatResult of round.cellSettlement.seats) {
    assert.equal(
      round.table.scores[seatResult.seat],
      round.firstHalfScores[seatResult.seat] + seatResult.score,
    );
    for (const redemption of seatResult.redemptions) {
      assert.equal(redemption.winner, redemption.cellOwner);
      if (redemption.kind === 'suit') assert.equal(redemption.cellSuit, redemption.winningSuit);
    }
  }
});
