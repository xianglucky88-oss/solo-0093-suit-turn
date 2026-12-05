// 线下赛记录的保存、打开与逐步重放。
// 记录只含开赛设置与动作日志；每一步重新套用领域规则，得到当时的实际赢家、采信证牌与扣除。
import { createOfflineMatch } from './setup.js';
import { recordPlay } from './play.js';
import { registerAppeal } from './appeal.js';

const RECORD_VERSION = 1;

export function serializeRecord(setup, actions) {
  return JSON.stringify({ version: RECORD_VERSION, kind: 'offline-appeal', setup, actions }, null, 2);
}

export function parseRecord(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('线下赛记录不是合法 JSON');
  }
  if (value?.version !== RECORD_VERSION || value.kind !== 'offline-appeal') {
    throw new Error('线下赛记录版本或类型不符');
  }
  if (!Array.isArray(value.actions)) throw new Error('线下赛记录缺少动作日志');
  return value;
}

export function replayRecord(value) {
  const record = typeof value === 'string' ? parseRecord(value) : value;
  const frames = [createOfflineMatch(record.setup)];
  for (const action of record.actions) {
    frames.push(applyAction(frames.at(-1), action));
  }
  return frames;
}

export function openRecord(text) {
  return replayRecord(parseRecord(text));
}

export function applyAction(match, action) {
  if (action.type === 'play') {
    return recordPlay(match, action.seat, action.card);
  }
  if (action.type === 'appeal') {
    return registerAppeal(match, action.appeal);
  }
  throw new Error(`未知的线下赛动作：${action?.type}`);
}

// 单步回顾：返回每个时点可展示的纯数据视图，全部来自当时已经发生的出牌。
export function frameSnapshot(match) {
  return {
    stage: match.stage,
    trump: match.trump,
    turn: ['A', 'B', 'C'][match.turn],
    played: match.played,
    tricks: match.tricks.map(trick => ({
      index: trick.index,
      half: trick.half,
      leadSuit: trick.leadSuit,
      leader: ['A', 'B', 'C'][trick.leaderSeat],
      winner: ['A', 'B', 'C'][trick.winnerSeat],
      trump: trick.trump,
      nextTrump: trick.nextTrump,
      appeal: trick.appeal,
      cards: trick.cards.map(play => ({
        seat: ['A', 'B', 'C'][play.seat],
        card: play.card,
      })),
    })),
    appeals: match.appeals.map(appeal => {
      const evidence = match.matching.assignments[appeal.id] ?? null;
      return {
        id: appeal.id,
        trickIndex: appeal.trickIndex,
        appellant: ['A', 'B', 'C'][appeal.appellant],
        respondent: ['A', 'B', 'C'][appeal.respondent],
        candidates: appeal.candidates,
        evidence: evidence?.card ?? null,
        revealedAt: evidence?.revealedAt ?? null,
        established: evidence !== null,
      };
    }),
    rejectedAppeals: match.rejectedAppeals,
    unassigned: match.matching.unassigned,
    deductions: match.deductions ?? [],
    attributedWins: match.attributedWins ?? null,
    scores: match.scores ?? null,
  };
}
