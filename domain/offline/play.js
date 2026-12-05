// 线下赛出牌与闭墩。
// 只允许轮到的人打自己尚未打过的牌；未跟色不拦截，实际打出的牌照实记录。
// 赢家、下一墩首攻与换主均按实际牌面结算，换主规则沿用线上规则：赢牌花色成为下一墩主色。
import { nextSeat } from '../turn.js';
import { winningPlay } from '../winner.js';
import { nextTrump } from '../trump.js';
import { halfLength } from '../contract.js';
import { cardById } from '../deck.js';
import { parseCardId, cardName } from './cards.js';
import { recomputeMatching } from './matching.js';
import { applyDeductions } from './scoring.js';

export function recordPlay(match, seatLabel, rawCard) {
  if (match.stage === 'sealed') throw new Error('已封盘，不能再出牌');
  const seat = seatIndex(seatLabel);
  if (seat !== match.turn) throw new Error(`还没轮到 ${seatLabel} 席出牌`);
  const cardId = parseCardId(rawCard);
  if (!match.hands[seat].includes(cardId)) {
    throw new Error(`${seatLabel} 席的起手牌中没有 ${cardName(cardId)}`);
  }
  if (match.played[seat].includes(cardId)) {
    throw new Error(`${seatLabel} 席已经打过 ${cardName(cardId)}，不能再打`);
  }

  const playIndex = match.events.length;
  const play = { seat, card: cardId, index: playIndex };
  const events = [...match.events, { kind: 'play', playIndex, seat, card: cardId }];
  const played = match.played.map((list, i) => (i === seat ? [...list, cardId] : list));
  const currentTrick = [...match.currentTrick, play];

  if (currentTrick.length < 3) {
    return { ...match, stage: 'playing', events, played, currentTrick, turn: nextSeat(seat) };
  }

  return closeTrick({ ...match, events, played, currentTrick });
}

function closeTrick(state) {
  const cards = state.currentTrick;
  const trickIndex = state.tricks.length;
  const half = trickIndex < halfLength ? 0 : 1;
  const leaderSeat = cards[0].seat;
  const leadSuit = cardById.get(cards[0].card).suit;
  // 赢墩与换主规则沿用线上实现，需要带 suit/rank 的牌对象；记录本身仍保存牌 ID。
  const objectPlays = cards.map(play => ({ seat: play.seat, card: cardById.get(play.card) }));
  const winnerPlay = winningPlay(objectPlays, state.trump);
  const winner = { seat: winnerPlay.seat, card: winnerPlay.card.id };
  const trumpAtClose = state.trump;
  const followingTrump = nextTrump(winnerPlay);
  const trick = {
    index: trickIndex,
    half,
    cards,
    leaderSeat,
    leadSuit,
    winnerSeat: winner.seat,
    trump: trumpAtClose,
    nextTrump: followingTrump,
    appeal: null,
  };
  const tricks = [...state.tricks, trick];
  const isLast = tricks.length === 6;
  const stage = isLast ? 'sealed' : 'window';
  const next = {
    ...state,
    tricks,
    currentTrick: [],
    turn: winner.seat,
    trump: followingTrump,
    stage,
  };
  return isLast ? sealMatch(next) : recomputeMatching(next);
}

export function seatIndex(label) {
  const index = ['A', 'B', 'C'].indexOf(label);
  if (index < 0) throw new Error(`席次须是 A、B、C 之一：${label}`);
  return index;
}

export function seatLabel(seat) {
  return ['A', 'B', 'C'][seat];
}

export function sealMatch(match) {
  const closed = { ...match, stage: 'sealed' };
  const withMatching = recomputeMatching(closed);
  return applyDeductions(withMatching);
}
