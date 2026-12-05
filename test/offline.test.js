import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createOfflineMatch,
  recordPlay,
  registerAppeal,
  recomputeMatching,
  applyDeductions,
  serializeRecord,
  openRecord,
  replayRecord,
  parseCardId,
  cardName,
} from '../domain/offline/index.js';
import {
  acceptanceSetup,
  canonicalActions,
  lateAppealActions,
  playActions,
} from '../domain/offline/fixture.js';

function replay(actions) {
  return replayRecord({ version: 1, kind: 'offline-appeal', setup: acceptanceSetup(), actions });
}
const seat = n => ['A', 'B', 'C'][n];

test('牌名解析同时支持中文与编号，并能反查中文名', () => {
  assert.equal(parseCardId('火二'), 'ember-2');
  assert.equal(parseCardId('潮六'), 'wave-6');
  assert.equal(parseCardId('leaf-3'), 'leaf-3');
  assert.equal(cardName('ember-2'), '火二');
  assert.throws(() => parseCardId('火七'), /无法识别/);
});

test('开赛设置拒绝重复牌、张数错误与非法承诺', () => {
  const setup = acceptanceSetup();
  assert.doesNotThrow(() => createOfflineMatch(setup));
  const duplicated = {
    ...setup,
    hands: [setup.hands[0], setup.hands[0], setup.hands[2]],
  };
  assert.throws(() => createOfflineMatch(duplicated), /互不重复/);
  assert.throws(() => createOfflineMatch({ ...setup, hands: [setup.hands[0].slice(0, 5), setup.hands[1], setup.hands[2]] }), /六张/);
  assert.throws(() => createOfflineMatch({ ...setup, pledges: [[1, 4], [1, 1], [1, 1]] }), /承诺/);
  assert.throws(() => createOfflineMatch({ ...setup, openingTrump: 'not-a-suit' }), /主色/);
});

test('只允许轮到的人打自己尚未打过的牌；未跟色照常记录', () => {
  // 未轮到。
  assert.throws(() => replay([{ type: 'play', seat: 'B', card: '叶一' }]), /还没轮到/);
  // 打他人手牌。
  assert.throws(() => replay([{ type: 'play', seat: 'A', card: '叶一' }]), /起手牌中没有/);
  // 重复打同一张。
  const withFirstTrick = playActions().slice(0, 3);
  assert.throws(() => replay([...withFirstTrick,
    { type: 'play', seat: 'C', card: '火三' },
    { type: 'play', seat: 'A', card: '火一' },
  ]), /已经打过/);
  // 第二墩 B 出潮三对首门火属未跟色，不拦截且照实记录。
  const frames = replay(playActions());
  const trick2 = frames.at(-1).tricks[1];
  assert.equal(trick2.cards[2].card, 'wave-3');
  assert.equal(trick2.cards[2].seat, 1);
});

test('六墩赢家、下一墩首攻与换主全部照实', () => {
  const final = replay(canonicalActions()).at(-1);
  assert.deepEqual(final.tricks.map(t => seat(t.winnerSeat)), ['C', 'B', 'A', 'C', 'B', 'C']);
  final.tricks.slice(1).forEach((trick, i) => {
    assert.equal(trick.leaderSeat, final.tricks[i].winnerSeat);
    assert.equal(trick.trump, final.tricks[i].nextTrump);
  });
  // 末墩赢家叶四为叶色，下墩主色随之换叶。
  assert.equal(final.tricks.at(-1).nextTrump, 'leaf');
});

test('申诉窗口、每墩一件、领牌者、后手异门与候选花色全部在记录位置拒绝', () => {
  const playOnly = replay(playActions());
  const first = playOnly.find(f => f.tricks.length === 1);
  const second = playOnly.find(f => f.tricks.length === 2);

  // 规范的四类拒绝在记录位置产生拒绝记录，而不是抛出异常。
  expectRejection(first, { trickIndex: 0, appellant: 'B', respondent: 'C', candidates: ['火三'] }, /领牌者/);
  expectRejection(second, { trickIndex: 1, appellant: 'C', respondent: 'A', candidates: ['火四'] }, /跟了色/);
  expectRejection(first, { trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['叶一'] }, /首门花色/);
  expectRejection(second, { trickIndex: 1, appellant: 'C', respondent: 'C', candidates: ['火三'] }, /自己/);
  expectRejection(second, { trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火二'] }, /^迟报/);

  const one = registerAppeal(first, { trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火二', '火六'] });
  expectRejection(one, { trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火二'] }, /每墩最多/);
  // 被拒绝的登记不进入有效申诉。
  assert.equal(one.appeals.length, 1);
});

function expectRejection(frame, raw, reasonMatch) {
  const before = frame.appeals.length;
  const next = registerAppeal(frame, raw);
  assert.equal(next.appeals.length, before);
  assert.match(next.rejectedAppeals.at(-1).reason, reasonMatch);
}

test('候选限一至三张且互不相同', () => {
  const first = replay(playActions()).find(f => f.tricks.length === 1);
  assert.throws(() => registerAppeal(first, { trickIndex: 0, appellant: 'A', respondent: 'B', candidates: [] }), /一至三张/);
  assert.throws(() => registerAppeal(first, { trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火二', '火二'] }), /互不相同/);
  assert.throws(() => registerAppeal(first, {
    trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火一', '火二', '火三', '火四'],
  }), /一至三张/);
});

test('只有被诉席亲自公开打出的候选牌才可采证；起手牌不能提前作证', () => {
  const first = replay(playActions()).find(f => f.tricks.length === 1);
  const registered = registerAppeal(first, {
    trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火二', '火六'],
  });
  // 登记当时 B 尚未公开任何火牌，无采证。
  assert.deepEqual(registered.matching.assignments, {});
  // 火二在 B 起手牌中但未打出前，不得采证。
  assert.ok(registered.hands[1].includes('ember-2'));
  assert.equal(registered.matching.unassigned.includes(0), true);
});

test('亮火二后只采第一件；亮火六后两件成立并换牌，火六归第一件、火二归第二件', () => {
  const frames = replay(canonicalActions());
  const afterEmber2 = frames.find(f => f.matching.assignments[0]?.card === 'ember-2');
  assert.equal(afterEmber2.matching.assignments[1], undefined);
  const afterEmber6 = frames.find(f => f.matching.assignments[0]?.card === 'ember-6');
  assert.equal(afterEmber6.matching.assignments[0].card, 'ember-6');
  assert.equal(afterEmber6.matching.assignments[1].card, 'ember-2');
});

test('一张证牌只归一件、一件最多一张；最大化成立数优先于申诉顺序', () => {
  // 手工构造：两件申诉都只接受火二，最多只能成立一件，优先更早的第一件。
  const match = createOfflineMatch(acceptanceSetup());
  let state = match;
  const firstThree = playActions().slice(0, 3);
  for (const action of firstThree) state = recordPlay(state, action.seat, action.card);
  state = registerAppeal(state, { trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火二'] });
  const nextThree = playActions().slice(3, 6);
  for (const action of nextThree) state = recordPlay(state, action.seat, action.card);
  state = registerAppeal(state, { trickIndex: 1, appellant: 'C', respondent: 'B', candidates: ['火二'] });
  const rest = playActions().slice(6, 9);
  for (const action of rest) state = recordPlay(state, action.seat, action.card);
  const established = Object.keys(state.matching.assignments).length;
  assert.equal(established, 1);
  assert.equal(state.matching.assignments[0].card, 'ember-2');
  assert.ok(state.matching.unassigned.includes(1));
});

test('新证牌可更换较早申诉的证牌以支持另案', () => {
  const frames = replay(canonicalActions());
  const before = frames.find(f => f.matching.assignments[0]?.card === 'ember-2');
  const after = frames.find(f => f.matching.assignments[1]?.card === 'ember-2');
  assert.equal(before.matching.assignments[0].card, 'ember-2');
  // 火六公开后，第一件改用火六，火二让给第二件。
  assert.equal(after.matching.assignments[0].card, 'ember-6');
  assert.equal(after.matching.assignments[1].card, 'ember-2');
});

test('封盘仍无证牌记不成立', () => {
  const match = createOfflineMatch(acceptanceSetup());
  let state = match;
  for (const action of playActions().slice(0, 3)) state = recordPlay(state, action.seat, action.card);
  // B 永远不会在本半局公开火五（火五是 A 的牌），候选不可能采证。
  state = registerAppeal(state, { trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火五'] });
  for (const action of playActions().slice(3)) state = recordPlay(state, action.seat, action.card);
  assert.equal(state.stage, 'sealed');
  assert.ok(state.matching.unassigned.includes(0));
  assert.deepEqual(state.deductions, []);
});

test('已成立申诉扣除被诉墩至半局结束的实赢墩，同一墩只扣一次且无人接收', () => {
  const final = replay(canonicalActions()).at(-1);
  // B 上半实赢墩 2，被诉墩为墩 2（索引 1），扣除后上半履约为 0。
  assert.deepEqual(final.actualWins[1], [1, 1]);
  assert.deepEqual(final.attributedWins[1], [0, 1]);
  const bDeductions = final.deductions.filter(d => d.seat === 1);
  assert.deepEqual(bDeductions.map(d => d.trickIndex), [1]);
  // 无人接收：扣除后三席赢墩总和比实际少 1。
  const actualSum = final.actualWins.flat().reduce((a, b) => a + b, 0);
  const attributedSum = final.attributedWins.flat().reduce((a, b) => a + b, 0);
  assert.equal(actualSum - attributedSum, 1);
});

test('晚到下半局的证牌仍追回上半局', () => {
  // 第一件申诉针对上半墩 1，证牌火六在下半墩 4 才公开。
  const final = replay(canonicalActions()).at(-1);
  const deduction = final.deductions.find(d => d.appealId === 0);
  assert.equal(deduction.card, 'ember-6');
  assert.equal(deduction.half, 0);
  assert.equal(final.attributedWins[1][0], 0);
});

test('最终三席依次得三、三、五分，评分使用归责后的前后半履约', () => {
  const final = replay(canonicalActions()).at(-1);
  assert.deepEqual(final.scores, [3, 3, 5]);
});

test('迟到变体：第二件移到火二亮出后登记，报迟到并拒绝', () => {
  const final = replay(lateAppealActions()).at(-1);
  assert.equal(final.appeals.length, 1);
  assert.equal(final.rejectedAppeals.length, 1);
  assert.match(final.rejectedAppeals[0].reason, /^迟报/);
  // 拒绝不影响第一件，也不改变总分。
  assert.deepEqual(final.scores, [3, 3, 5]);
});

test('末墩窗口在封盘时关闭，封盘后登记被拒', () => {
  const sealed = replay(playActions()).at(-1);
  assert.equal(sealed.stage, 'sealed');
  const rejected = registerAppeal(sealed, {
    trickIndex: 5, appellant: 'B', respondent: 'C', candidates: ['叶六'],
  });
  assert.match(rejected.rejectedAppeals.at(-1).reason, /封盘/);
  assert.equal(rejected.appeals.length, 0);
});

test('保存后打开逐步重放，每步复现赢家、采信与扣除；普通回顾照常', () => {
  const frames = replay(canonicalActions());
  const text = serializeRecord(acceptanceSetup(), canonicalActions());
  const reopened = openRecord(text);
  assert.equal(reopened.length, frames.length);
  assert.deepEqual(reopened.at(-1), frames.at(-1));
  // 普通逐墩回顾不依赖申诉也能重建赢家。
  const plain = replay(playActions());
  assert.deepEqual(
    plain.at(-1).tricks.map(t => seat(t.winnerSeat)),
    ['C', 'B', 'A', 'C', 'B', 'C'],
  );
  // 损坏记录被拒绝。
  assert.throws(() => openRecord('{bad'), /合法 JSON/);
  assert.throws(() => openRecord(JSON.stringify({ version: 2, kind: 'offline-appeal', actions: [] })), /版本或类型/);
});

test('recomputeMatching 可在任意回顾时点复算且不改变已发生出牌', () => {
  const frames = replay(canonicalActions());
  for (const frame of frames) {
    const again = recomputeMatching(frame);
    assert.deepEqual(again.matching, frame.matching);
    assert.deepEqual(again.played, frame.played);
    assert.deepEqual(again.tricks.map(t => t.cards), frame.tricks.map(t => t.cards));
  }
});

test('applyDeductions 幂等：重复归责不重复扣除', () => {
  const final = replay(canonicalActions()).at(-1);
  const again = applyDeductions(final);
  assert.deepEqual(again.attributedWins, final.attributedWins);
  assert.deepEqual(again.deductions, final.deductions);
  assert.deepEqual(again.scores, final.scores);
});
