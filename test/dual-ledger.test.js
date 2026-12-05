import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolveDualLedger, isDualLedgerRecord, normalizeCardRef } from '../domain/dual-ledger.js';
import { validateRecord } from '../domain/replay.js';
import { deck } from '../domain/deck.js';

const readSample = async name =>
  JSON.parse(await readFile(new URL(`../tools/sample-dual-${name}.json`, import.meta.url), 'utf8'));

test('普通 v1 赛记仍由原回顾规则打开，且不会被识别成双印记简记', () => {
  const record = { version: 1, seed: 718, goals: [1, 1], moves: [] };
  assert.equal(isDualLedgerRecord(record), false);
  const frames = validateRecord(record);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].seed, 718);
});

test('唯一补记样例逐步重播、补出第二印记并按原契约计分', async () => {
  const result = resolveDualLedger(await readSample('unique'));
  assert.equal(result.status, 'unique');
  assert.equal(result.complete, true);
  assert.equal(result.frames.length, 19);
  assert.equal(result.completionByPlay[4].cardId, 'leaf-3');
  assert.equal(result.completionByPlay[4].reported, 'ember');
  assert.equal(result.completionByPlay[4].inferred, true);
  assert.deepEqual(result.completion.slice(0, 6), ['ember', 'ember', 'ember', 'ember', 'ember', 'ember']);
  assert.deepEqual(result.tricks.map(t => t.winner), [2, 1, 2, 2, 2, 1]);
  assert.deepEqual(result.tricks.map(t => t.nextTrump), ['ember', 'leaf', 'wave', 'wave', 'ember', 'wave']);
  assert.deepEqual(result.wins, [[0, 0], [1, 1], [2, 2]]);
  assert.deepEqual(result.scores, [-4, 10, 0]);
  assert.deepEqual(result.rankings.map(item => [item.seat, item.rank]), [[1, 1], [2, 2], [0, 3]]);
  assert.equal(result.tricks[1].cards[1].reportSource, 'inferred');
  assert.match(result.summary, /唯一合法补记/);
});

test('多套补记时定位最早不确定报色并列出可行选择', async () => {
  const result = resolveDualLedger(await readSample('ambiguous'));
  assert.equal(result.status, 'ambiguous');
  assert.equal(result.solutionCount, 2);
  assert.deepEqual(result.frames, []);
  assert.deepEqual(result.ambiguity, {
    playIndex: 15,
    playNumber: 16,
    trickIndex: 5,
    trickNumber: 6,
    slot: 0,
    slotLabel: '领出',
    seat: 2,
    seatName: '南席',
    cardId: 'wave-4',
    cardLabel: '潮4（双印：叶）',
    choices: ['wave', 'leaf'],
    choiceLabels: ['潮', '叶'],
    possibleCount: 2,
    solutionCount: 2,
  });
  assert.match(result.summary, /最早仍说不准的是第 16 张/);
  assert.match(result.summary, /潮 \/ 叶/);
});

test('无解样例标出第一次无法解释的墩记位置', async () => {
  const result = resolveDualLedger(await readSample('impossible'));
  assert.equal(result.status, 'impossible');
  assert.equal(result.frames.length, 0);
  assert.equal(result.firstError.code, 'winner-mismatch');
  assert.equal(result.firstError.position.stage, 'trick-record');
  assert.equal(result.firstError.position.index, 2);
  assert.equal(result.firstError.position.playNumber, 3);
  assert.equal(result.firstError.position.trickNumber, 1);
  assert.match(result.firstError.message, /记下的赢家是 你/);
  assert.match(result.summary, /第一次无法/);
});

test('同点同报色按先出优先，双印记赢家改用未报印记', () => {
  const rest = deck.map(card => card.id).filter(id => !['ember-2', 'leaf-1', 'wave-2'].includes(id));
  const record = {
    openingTrump: 'wave',
    contracts: [[1, 1], [1, 1], [1, 1]],
    hands: [
      ['ember-2', ...rest.slice(0, 5)],
      ['leaf-1', ...rest.slice(5, 10)],
      ['wave-2', ...rest.slice(10, 15)],
    ],
    marks: { 'ember-2': 'wave', 'wave-2': 'ember' },
    plays: [
      { card: 'ember-2', report: 'ember' },
      { card: 'leaf-1', report: 'leaf' },
      { card: 'wave-2', report: 'ember' },
    ],
    tricks: [{ winner: 0, nextTrump: 'wave' }],
  };
  const result = resolveDualLedger(record);
  assert.equal(result.status, 'unique', result.summary);
  assert.equal(result.tricks[0].winner, 0);
  assert.equal(result.tricks[0].cards[0].card.id, 'ember-2');
  assert.equal(result.tricks[0].nextTrump, 'wave');
});

test('后手有能报领色的牌时，漏报双印牌也必须补成领色', () => {
  const record = {
    openingTrump: 'wave',
    contracts: [[1, 1], [1, 1], [1, 1]],
    hands: [
      ['ember-3', 'leaf-2', 'leaf-3', 'leaf-4', 'leaf-5', 'wave-2'],
      ['wave-3', 'ember-2', 'wave-5', 'ember-5', 'leaf-1', 'wave-1'],
      ['ember-6', 'ember-1', 'wave-6', 'leaf-6', 'ember-4', 'wave-4'],
    ],
    marks: { 'leaf-3': 'ember', 'ember-5': 'leaf' },
    plays: [
      { card: 'ember-3', report: 'ember' },
      { card: 'ember-2', report: 'ember' },
      { card: 'ember-6', report: 'ember' },
      { card: 'ember-1', report: 'ember' },
      { card: 'leaf-3' }, // 漏报；本席剩余中只有它能报火领色。
      { card: 'ember-5', report: 'ember' },
    ],
    tricks: [
      { winner: 2, nextTrump: 'ember' },
      { winner: 1, nextTrump: 'leaf' },
    ],
  };
  const result = resolveDualLedger(record);
  assert.equal(result.status, 'unique', result.summary);
  assert.equal(result.completion[4], 'ember');
  assert.equal(result.frames[5].play.report, 'ember');
  assert.equal(result.frames[5].play.reportSource, 'inferred');
});

test('中途停记按实际前缀核对，不要求凑满六墩也不结算', async () => {
  const full = await readSample('unique');
  const partial = {
    ...full,
    plays: full.plays.slice(0, 5),
    tricks: full.tricks.slice(0, 1),
  };
  const result = resolveDualLedger(partial);
  assert.equal(result.status, 'unique');
  assert.equal(result.complete, false);
  assert.equal(result.scores, null);
  assert.equal(result.rankings, null);
  assert.equal(result.frames.length, 6);
  assert.equal(result.frames.at(-1).history.length, 1);
  assert.equal(result.frames.at(-1).trick.length, 2);
});

test('中文牌名、中文席次和损坏 JSON 都给出结构化首错而不是抛出', () => {
  assert.equal(normalizeCardRef('火二').id, 'ember-2');
  const chinese = resolveDualLedger({
    text: '{"broken":',
  });
  assert.equal(chinese.status, 'impossible');
  assert.equal(chinese.firstError.position.stage, 'setup');

  const badSeat = resolveDualLedger({
    openingTrump: '潮',
    hands: [
      ['火一', '火二', '火三', '火四', '火五', '火六'],
      ['潮一', '潮二', '潮三', '潮四', '潮五', '潮六'],
      ['叶一', '叶二', '叶三', '叶四', '叶五', '叶六'],
    ],
    plays: [{ card: '火一', report: '火' }],
    tricks: [{ winner: '不存在的席' }],
  });
  assert.equal(badSeat.status, 'impossible');
  assert.match(badSeat.firstError.message, /须是/);
});

test('记录的报色不属于该牌印记时在对应出牌位置失败', () => {
  const result = resolveDualLedger({
    openingTrump: 'wave',
    hands: [
      ['ember-1', 'ember-2', 'ember-3', 'ember-4', 'ember-5', 'ember-6'],
      ['wave-1', 'wave-2', 'wave-3', 'wave-4', 'wave-5', 'wave-6'],
      ['leaf-1', 'leaf-2', 'leaf-3', 'leaf-4', 'leaf-5', 'leaf-6'],
    ],
    marks: { 'ember-2': 'wave' },
    plays: [{ card: 'ember-2', report: 'leaf' }],
  });
  assert.equal(result.status, 'impossible');
  assert.equal(result.firstError.code, 'recorded-report-not-mark');
  assert.equal(result.firstError.position.playNumber, 1);
});

test('同一张实体牌重复出现时，在第二次出现的位置定位', async () => {
  const base = await readSample('unique');
  const result = resolveDualLedger({
    ...base,
    plays: [...base.plays, { card: 'ember-3' }],
  });
  assert.equal(result.status, 'impossible');
  assert.equal(result.firstError.code, 'duplicate-card');
  assert.equal(result.firstError.position.index, 18);
  assert.equal(result.firstError.position.playNumber, 19);
});
