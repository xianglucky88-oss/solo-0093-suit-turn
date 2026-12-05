// 线下赛申诉记分演示：与页面领域实现相同的纯领域流程，逐时点可复现实际赢家、采信证牌与扣除。
import assert from 'node:assert/strict';
import {
  replayRecord,
  frameSnapshot,
  serializeRecord,
  openRecord,
  registerAppeal,
  cardName,
} from '../domain/offline/index.js';
import { acceptanceSetup, canonicalActions, lateAppealActions } from '../domain/offline/fixture.js';

const seatOf = seat => ['A', 'B', 'C'][seat];
const suitOf = id => ({ ember: '火', wave: '潮', leaf: '叶' })[id];

function run(actions) {
  return replayRecord({ version: 1, kind: 'offline-appeal', setup: acceptanceSetup(), actions });
}

// 按事件增量打印：闭墩时打印实际赢家与换主；登记/换证时打印当时采信；封盘打印扣除。
function printTrace(frames) {
  let lastTrickCount = 0;
  let lastAssignmentKey = '';
  let lastRejectedCount = 0;
  for (const [step, frame] of frames.entries()) {
    if (frame.tricks.length > lastTrickCount) {
      const trick = frame.tricks.at(-1);
      const plays = trick.cards.map(play => `${seatOf(play.seat)}:${cardName(play.card)}`).join(' ');
      console.log(
        `第${step}步 墩${trick.index + 1}（${trick.half === 0 ? '上半' : '下半'}）${plays}` +
        `｜首门${suitOf(trick.leadSuit)} 主${suitOf(trick.trump)} → 赢家 ${seatOf(trick.winnerSeat)}` +
        `，下墩首攻 ${seatOf(trick.winnerSeat)}，下墩主色 ${suitOf(trick.nextTrump)}`);
      lastTrickCount = trick.index + 1;
    }
    const key = JSON.stringify(frame.matching.assignments);
    if (frame.appeals.length && key !== lastAssignmentKey) {
      for (const appeal of frame.appeals) {
        const evidence = frame.matching.assignments[appeal.id];
        console.log(
          `  申诉 #${appeal.id} ${seatOf(appeal.appellant)}→${seatOf(appeal.respondent)}` +
          `（墩${appeal.trickIndex + 1}）候选 ${appeal.candidates.map(cardName).join('/')}` +
          ` → ${evidence ? `采 ${cardName(evidence.card)}` : '待证（封盘仍无证则不成立）'}`);
      }
      lastAssignmentKey = key;
    }
    // 拒绝记录会保留在后续帧中，只打印本帧相比上一帧新增的拒绝。
    while (frame.rejectedAppeals.length > lastRejectedCount) {
      const rejected = frame.rejectedAppeals[lastRejectedCount];
      console.log(`  拒绝登记：${rejected.reason}`);
      lastRejectedCount += 1;
    }
  }
  const finalFrame = frames.at(-1);
  console.log('归责扣除：', finalFrame.deductions.map(d =>
    `${seatOf(d.seat)} 席墩${d.trickIndex + 1}（证牌 ${cardName(d.card)}）`).join('；') || '无');
  console.log('归责后履约：', finalFrame.attributedWins.map((wins, seat) =>
    `${seatOf(seat)} 上${wins[0]}下${wins[1]}`).join('，'));
  console.log('最终得分：', finalFrame.scores.map((score, seat) => `${seatOf(seat)}=${score}`).join('，'));
}

function assertCanonical() {
  const frames = run(canonicalActions());
  const snapshot = frameSnapshot(frames.at(-1));

  // 六墩赢家：C、B、A、C、B、C；下一墩首攻即上一墩赢家，主色随赢牌换。
  assert.deepEqual(snapshot.tricks.map(t => t.winner), ['C', 'B', 'A', 'C', 'B', 'C']);
  snapshot.tricks.slice(1).forEach((trick, i) => {
    assert.equal(trick.leader, snapshot.tricks[i].winner);
    assert.equal(trick.trump, snapshot.tricks[i].nextTrump);
  });

  // 亮火二后只采第一件；亮火六后两件都成立，火六归第一件、火二归第二件。
  const afterEmber2 = findFrameAfterCard(frames, 'ember-2');
  assert.equal(afterEmber2.appeals.length, 2);
  assert.equal(afterEmber2.matching.assignments[0].card, 'ember-2');
  assert.equal(afterEmber2.matching.assignments[1], undefined);

  const afterEmber6 = findFrameAfterCard(frames, 'ember-6');
  assert.equal(afterEmber6.matching.assignments[0].card, 'ember-6');
  assert.equal(afterEmber6.matching.assignments[1].card, 'ember-2');

  // B 的上半履约从一减到零；同一旧赢墩不会重复扣；C 不受影响。
  assert.deepEqual(snapshot.attributedWins, [[1, 0], [0, 1], [1, 2]]);
  const bDeductions = snapshot.deductions.filter(d => d.seat === 1);
  assert.deepEqual(bDeductions.map(d => d.trickIndex), [1]);
  assert.equal(new Set(bDeductions.map(d => `${d.seat}:${d.trickIndex}`)).size, bDeductions.length);

  // 最终三席依次得三、三、五分。
  assert.deepEqual(snapshot.scores, [3, 3, 5]);

  // 保存后打开，逐步重放结果完全一致；普通回顾（逐墩赢家）照常可用。
  const text = serializeRecord(acceptanceSetup(), canonicalActions());
  const reopened = openRecord(text);
  assert.deepEqual(reopened.at(-1), frames.at(-1));
  assert.deepEqual(frameSnapshot(reopened.at(-1)).tricks, snapshot.tricks);

  console.log('通过 · 标准件：火二先归第一件，火六亮后换牌，两件成立，B 上半归责为 0，总分 3/3/5');
  return frames;
}

function assertLate() {
  const frames = run(lateAppealActions());
  const finalFrame = frames.at(-1);
  assert.equal(finalFrame.appeals.length, 1);
  assert.equal(finalFrame.rejectedAppeals.length, 1);
  assert.match(finalFrame.rejectedAppeals[0].reason, /^迟报/);
  // 被拒绝的申诉不占墩、不采证、不扣分；第一件在火二亮出时即成立。
  // 因第二件被拒、无人争抢火二，第一件保留最早公开的火二即可。
  assert.equal(finalFrame.matching.assignments[0].card, 'ember-2');
  assert.deepEqual(finalFrame.scores, [3, 3, 5]);
  console.log('通过 · 迟到件：第二件移到火二亮出后登记，按迟报拒绝，且不影响第一件');
  return frames;
}

function assertGuards() {
  const opening = replayRecord({
    version: 1, kind: 'offline-appeal', setup: acceptanceSetup(), actions: [],
  })[0];

  // 未轮到的人不能出牌。
  assert.throws(() => replayRecord({
    version: 1, kind: 'offline-appeal', setup: acceptanceSetup(),
    actions: [{ type: 'play', seat: 'B', card: '叶一' }],
  }), /还没轮到/);

  // 首墩 A 领牌，闭墩后应由赢家 C 首攻，A 抢先出牌被拒。
  assert.throws(() => replayRecord({
    version: 1, kind: 'offline-appeal', setup: acceptanceSetup(),
    actions: [
      { type: 'play', seat: 'A', card: '火一' },
      { type: 'play', seat: 'B', card: '叶一' },
      { type: 'play', seat: 'C', card: '潮二' },
      { type: 'play', seat: 'A', card: '火四' },
    ],
  }), /还没轮到/);

  // 只能打自己尚未打过的牌（构造一张 A 已打过的牌在后续轮次再打）。
  assert.throws(() => replayRecord({
    version: 1, kind: 'offline-appeal', setup: acceptanceSetup(),
    actions: canonicalActions().slice(0, 3).concat([
      { type: 'play', seat: 'C', card: '火三' },
      { type: 'play', seat: 'A', card: '火一' },
    ]),
  }), /已经打过/);

  // 打他人起手牌被拒。
  assert.throws(() => replayRecord({
    version: 1, kind: 'offline-appeal', setup: acceptanceSetup(),
    actions: [{ type: 'play', seat: 'A', card: '叶一' }],
  }), /起手牌中没有/);

  // 未跟色不拦截：第二墩 C 首攻火，A 持火四跟火，B 出潮三属异门，照常记录并可被申诉。
  const revokeFrame = run(canonicalActions()).find(frame => frame.tricks.length === 2);
  assert.equal(revokeFrame.tricks[1].cards[2].card, 'wave-3');

  // 申诉人不是领牌者、被诉人跟色、每墩超数、非首门牌候选均在登记位置拒绝。
  // 干净重放只含出牌、不含任何申诉，保证拒绝计数从 0 开始。
  const playOnly = replayRecord({
    version: 1, kind: 'offline-appeal', setup: acceptanceSetup(),
    actions: canonicalActions().filter(action => action.type === 'play'),
  });
  const cleanFirst = () => playOnly.find(frame => frame.tricks.length === 1);
  const cleanSecond = () => playOnly.find(frame => frame.tricks.length === 2);
  assertRejected(cleanFirst(), {
    trickIndex: 0, appellant: 'B', respondent: 'C', candidates: ['火三'],
  }, /申诉人不是领牌者/);
  // 第二墩 C 领牌，A 出火四跟色、B 出潮三异门：诉跟色的 A 被拒。
  assertRejected(cleanSecond(), {
    trickIndex: 1, appellant: 'C', respondent: 'A', candidates: ['火四'],
  }, /其实跟了色/);
  assertRejected(cleanFirst(), {
    trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['叶一'],
  }, /首门花色/);
  // 后手校验：领牌者不能诉在自己之前出牌的人（用第二墩 A 的位置在 C 之后构造反向）。
  assertRejected(cleanSecond(), {
    trickIndex: 1, appellant: 'C', respondent: 'C', candidates: ['火三'],
  }, /不能是申诉人自己/);

  // 每墩超数：先在干净帧登记一件，再在结果帧上登记第二件，第二件被拒且不新增有效申诉。
  const withOne = registerAppeal(cleanFirst(), {
    trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火二', '火六'],
  });
  const overLimit = registerAppeal(withOne, {
    trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火二'],
  });
  assert.equal(overLimit.appeals.length, 1);
  assert.match(overLimit.rejectedAppeals.at(-1).reason, /每墩最多/);

  // 迟报：第二墩闭墩后再回头登记第一墩。
  const atSecond = playOnly.find(frame => frame.tricks.length === 2);
  assertRejected(atSecond, {
    trickIndex: 0, appellant: 'A', respondent: 'B', candidates: ['火二'],
  }, /^迟报/);

  assert.ok(opening);
  console.log('通过 · 出牌轮次、未跟色照记与四类申诉拒绝规则');
}

function assertRejected(frame, appealRaw, reasonMatch) {
  const acceptedBefore = frame.appeals.length;
  const next = registerAppeal(frame, appealRaw);
  // 被拒绝的登记不进入有效申诉列表。
  assert.equal(next.appeals.length, acceptedBefore);
  assert.ok(next.rejectedAppeals.length >= 1);
  assert.match(next.rejectedAppeals.at(-1).reason, reasonMatch);
}

function findFrameAfterCard(frames, cardId) {
  for (const frame of frames) {
    const hit = frame.appeals.some(appeal => frame.matching.assignments[appeal.id]?.card === cardId);
    if (hit) return frame;
  }
  throw new Error(`没有帧采信 ${cardId}`);
}

const requested = process.argv[2];
if (requested === 'late') {
  printTrace(assertLate());
} else if (requested === 'guards') {
  assertGuards();
} else {
  printTrace(assertCanonical());
  assertGuards();
  assertLate();
}
