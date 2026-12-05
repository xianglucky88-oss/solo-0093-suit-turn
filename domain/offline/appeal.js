// 线下赛申诉登记。
// 窗口：闭墩之后至下一墩首张牌之前；末墩窗口在封盘时关闭。
// 每墩最多一件；申诉人必须是该墩领牌者；被诉人须是该墩中出牌颜色与首门不同的一名后手。
// 作证候选须是首门花色中一至三张互不相同的牌；起手牌与未来回放均不能提前作证（由匹配阶段保证）。
import { cardById } from '../deck.js';
import { parseCardId, cardName } from './cards.js';
import { seatIndex, seatLabel } from './play.js';
import { recomputeMatching } from './matching.js';

export function registerAppeal(match, raw) {
  const trickIndex = raw?.trickIndex;
  const appellant = parseSeat(raw?.appellant);
  const respondent = parseSeat(raw?.respondent);
  const candidates = parseCandidates(raw?.candidates);

  const rejection = validateAppeal(match, trickIndex, appellant, respondent, candidates);
  const base = {
    trickIndex,
    appellant,
    respondent,
    candidates,
    registeredAt: match.events.length,
  };
  if (rejection) {
    const record = { ...base, status: 'rejected', reason: rejection };
    return {
      ...match,
      rejectedAppeals: [...match.rejectedAppeals, record],
      events: [...match.events, { kind: 'rejected-appeal', appeal: record }],
    };
  }

  const appeal = { ...base, id: match.appeals.length, status: 'pending' };
  const tricks = match.tricks.map((trick, i) =>
    i === trickIndex ? { ...trick, appeal: appeal.id } : trick);
  const next = {
    ...match,
    appeals: [...match.appeals, appeal],
    tricks,
    stage: 'window',
  };
  return recomputeMatching({
    ...next,
    events: [...next.events, { kind: 'appeal', appealId: appeal.id }],
  });
}

function parseSeat(value) {
  try {
    return seatIndex(value);
  } catch {
    throw new Error(`席次须是 A、B、C 之一：${value}`);
  }
}

function parseCandidates(rawCandidates) {
  if (!Array.isArray(rawCandidates) || rawCandidates.length < 1 || rawCandidates.length > 3) {
    throw new Error('每件申诉须选该首门中一至三张牌接受作证');
  }
  const ids = rawCandidates.map(parseCardId);
  if (new Set(ids).size !== ids.length) throw new Error('作证候选牌互不相同');
  return ids;
}

function validateAppeal(match, trickIndex, appellant, respondent, candidates) {
  if (!Number.isInteger(trickIndex) || trickIndex < 0 || trickIndex >= match.tricks.length) {
    return '迟报：该墩的申诉窗口已经关闭';
  }
  if (match.stage === 'sealed') return '迟报：封盘时末墩窗口已关闭';
  if (trickIndex !== match.tricks.length - 1) {
    return '迟报：只允许在闭墩后至下一墩首牌前登记该墩申诉';
  }
  const trick = match.tricks[trickIndex];
  if (appellant !== trick.leaderSeat) {
    return `申诉人不是领牌者：该墩由 ${seatLabel(trick.leaderSeat)} 席领牌`;
  }
  if (trick.appeal !== null) return '超数：每墩最多登记一件申诉';
  if (respondent === appellant) return '被申诉人不能是申诉人自己';
  const appellantOrder = trick.cards.findIndex(play => play.seat === appellant);
  const respondentOrder = trick.cards.findIndex(play => play.seat === respondent);
  if (respondentOrder < 0) return '被申诉人不在该墩的出牌名单中';
  const respondentPlay = trick.cards[respondentOrder];
  const respondentCard = cardById.get(respondentPlay.card);
  // 先判跟色：后手即使跟了色也要明确报“其实跟了色”，而不是混入位置校验。
  if (respondentCard.suit === trick.leadSuit) {
    return '被申诉人其实跟了色，申诉不成立';
  }
  if (respondentOrder <= appellantOrder) {
    return '只能针对该墩出牌顺序在领牌者之后的一名后手';
  }
  if (candidates.some(id => cardById.get(id)?.suit !== trick.leadSuit)) {
    return '作证候选必须属于该墩首门花色';
  }
  return null;
}

export function appealById(match, id) {
  return match.appeals.find(appeal => appeal.id === id) ?? null;
}

export function describeAppeal(appeal) {
  return {
    ...appeal,
    appellant: seatLabel(appeal.appellant),
    respondent: seatLabel(appeal.respondent),
    candidates: appeal.candidates.map(cardName),
  };
}
