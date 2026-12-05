import { cardById } from '../deck.js';
import { nextSeat } from '../turn.js';
import { scoreContracts } from '../scoring.js';
import { createEscrowTable } from './table.js';
import { isEscrowTrick, escrowCost } from './rules.js';
import { reconcileClaims, rebuildWins } from './claims.js';

export function escrowLegalCards(table, seat) {
  const available = table.hands[seat].map(id => cardById.get(id));
  const lead = table.trick[0]?.card.suit;
  const follow = available.filter(card => card.suit === lead);
  return follow.length ? follow : available;
}

// 逐张核对轮到的席位、持牌和跟色。
export function playEscrowCard(table, seat, cardId) {
  if (table.scores) throw new Error('这一局已经结约');
  if (!Number.isInteger(seat) || seat < 0 || seat > 2) throw new Error('席位须是 A、B、C（0、1、2）');
  if (seat !== table.seat) throw new Error(`还没轮到${'ABC'[seat]}席，当前轮到${'ABC'[table.seat]}席`);
  const card = cardById.get(cardId);
  if (!card || !table.hands[seat].includes(cardId)) throw new Error('该席手中没有这张牌');
  if (!escrowLegalCards(table, seat).some(candidate => candidate.id === cardId)) {
    throw new Error('持有首门花色时必须跟色');
  }

  const hands = table.hands.map((hand, index) => index === seat ? hand.filter(id => id !== cardId) : hand);
  const cards = [...table.trick, { seat, card }];
  if (cards.length < 3) {
    return { ...table, hands, trick: cards, seat: nextSeat(seat) };
  }
  return settleTrick(table, hands, cards);
}

function settleTrick(table, hands, cards) {
  const trickNo = table.nextTrick;
  const leadSeat = table.lead;
  const trump = table.trump;
  const history = [...table.history, {
    trick: trickNo, lead: leadSeat, trump, cards,
    kind: isEscrowTrick(cards, trump) ? 'escrow' : 'normal',
  }];

  if (isEscrowTrick(cards, trump)) {
    const escrow = {
      id: `E${table.escrows.length + 1}`,
      sourceTrick: trickNo,
      suit: cards[0].card.suit,
      cost: escrowCost(cards),
      cards: cards.map(play => play.card.id),
      lead: leadSeat,
      trump,
    };
    // 寄存墩没有赢家：三张照常用掉并占一个墩位，下一墩保留原先的首攻和主色。
    const next = {
      ...table, hands, history, trick: [], nextTrick: trickNo + 1,
      escrows: [...table.escrows, escrow],
      seat: leadSeat, lead: leadSeat, trump,
    };
    return finishIfDone(next);
  }

  // 普通墩照常判赢家并换主。
  const winnerPlay = cards.reduce((best, play) => {
    const powerOf = p => (p.card.suit === trump ? 12 + p.card.rank
      : p.card.suit === cards[0].card.suit ? 6 + p.card.rank : p.card.rank);
    return powerOf(play) > powerOf(best) ? play : best;
  });
  const normal = {
    trick: trickNo,
    seat: winnerPlay.seat,
    card: winnerPlay.card,
    lead: leadSeat,
    trump,
  };
  const normalTricks = [...table.normalTricks, normal];
  // 用截至本墩的全部普通胜墩整体重排尚未封盘的归属。
  const claims = reconcileClaims(table.escrows, normalTricks, table.deadlines);
  const wins = rebuildWins(normalTricks, claims, table.escrows);
  const next = {
    ...table, hands, history, trick: [], nextTrick: trickNo + 1,
    normalTricks, claims, wins,
    seat: winnerPlay.seat, lead: winnerPlay.seat, trump: winnerPlay.card.suit,
  };
  return finishIfDone(next);
}

function finishIfDone(table) {
  if (!table.hands.every(hand => hand.length === 0)) return table;
  // 封盘后未领回的寄存墩作废；普通胜墩记自己所在半局，寄存墩按来源半局计入领回者。
  return { ...table, scores: scoreContracts(table.contracts, table.wins) };
}

// 按一整墩三张连续录入（验收与批量重放用），自动按顺时针核对席位。
export function playEscrowTrick(table, cardIds) {
  if (!Array.isArray(cardIds) || cardIds.length !== 3) throw new Error('每墩须录入三张牌');
  let next = table;
  for (let offset = 0; offset < 3; offset += 1) {
    const seat = (next.lead + offset) % 3;
    next = playEscrowCard(next, seat, cardIds[offset]);
  }
  return next;
}

export function replayEscrow(spec, tricks) {
  if (!Array.isArray(tricks)) throw new Error('重放记录须是墩数组');
  const frames = [createEscrowTable(spec)];
  for (const cardIds of tricks) frames.push(playEscrowTrick(frames.at(-1), cardIds));
  return frames;
}
