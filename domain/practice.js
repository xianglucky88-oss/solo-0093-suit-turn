import { cardById } from './deck.js';
import { suits } from './suits.js';
import { nextSeat } from './turn.js';
import { winningPlay } from './winner.js';
import { nextTrump } from './trump.js';

export const practiceSeatNames = ['A', 'B', 'C'];
export const practiceTricks = 2;
export const practiceSeats = practiceSeatNames.length;

export function validatePracticeSetup(setup) {
  if (!setup || typeof setup !== 'object') throw new Error('练习开局格式有误');
  if (!suits.includes(setup.trump)) throw new Error('开局主色须为火、潮或叶');
  if (!Number.isInteger(setup.leadSeat) || setup.leadSeat < 0 || setup.leadSeat >= practiceSeats) throw new Error('首攻席须为 A、B 或 C');
  if (!Array.isArray(setup.hands) || setup.hands.length !== practiceSeats) throw new Error('三席各须摆两张手牌');
  for (const hand of setup.hands) {
    if (!Array.isArray(hand) || hand.length !== 2) throw new Error('三席各须摆两张手牌');
  }
  if (!Array.isArray(setup.rack) || setup.rack.length !== 2) throw new Error('公开架牌须为两张');
  const ids = [...setup.hands.flat(), ...setup.rack];
  if (ids.some(id => !cardById.has(id))) throw new Error('八张牌须取自原牌组');
  if (new Set(ids).size !== 8) throw new Error('八张牌互不重复');
  return {
    trump: setup.trump,
    leadSeat: setup.leadSeat,
    hands: setup.hands.map(hand => [...hand]),
    rack: [...setup.rack],
  };
}

export function createPractice(setup) {
  const clean = validatePracticeSetup(setup);
  return {
    setup: clean,
    hands: clean.hands.map(hand => [...hand]),
    rack: [...clean.rack],
    trump: clean.trump,
    seat: clean.leadSeat,
    trick: [],
    history: [],
    wins: practiceSeatNames.map(() => 0),
    finished: false,
  };
}

export function practiceActionKey(action) {
  if (action?.kind === 'hand') return `hand:${action.card}`;
  if (action?.kind === 'exchange') return `exchange:${action.take}:${action.give}`;
  return '';
}

export function samePracticeAction(a, b) { return practiceActionKey(a) === practiceActionKey(b); }

function handActions(hand) { return hand.map(card => ({ kind: 'hand', card })); }
function exchangeActions(hand, rack) {
  return rack.flatMap(take => hand.map(give => ({ kind: 'exchange', take, give })));
}

export function legalPracticeActions(table) {
  if (table.finished) return [];
  const hand = table.hands[table.seat];
  const lead = table.trick[0]?.card.suit;
  if (!lead) return [...handActions(hand), ...exchangeActions(hand, table.rack)];
  const sameSuit = handCardsOf(hand, lead);
  if (sameSuit.length) return sameSuit;
  if (table.rack.some(id => cardById.get(id).suit === lead)) {
    return exchangeActions(hand, table.rack.filter(id => cardById.get(id).suit === lead));
  }
  return [...handActions(hand), ...exchangeActions(hand, table.rack)];
}

function handCardsOf(hand, suit) {
  return hand.filter(id => cardById.get(id).suit === suit).map(card => ({ kind: 'hand', card }));
}

function nextAfterPlay(table, seat, play, hands, rack) {
  const cards = [...table.trick, { seat, card: play }];
  if (cards.length < practiceSeats) return { ...table, hands, rack, trick: cards, seat: nextSeat(seat) };
  const winner = winningPlay(cards, table.trump);
  const history = [...table.history, { cards, winner: winner.seat, trump: table.trump, nextTrump: nextTrump(winner) }];
  const wins = table.wins.map((count, index) => index === winner.seat ? count + 1 : count);
  return {
    ...table,
    hands,
    rack,
    trick: [],
    history,
    wins,
    seat: winner.seat,
    trump: nextTrump(winner),
    finished: history.length >= practiceTricks,
  };
}

export function applyPracticeAction(table, action) {
  if (table.finished) throw new Error('练习已经结束');
  if (!legalPracticeActions(table).some(candidate => samePracticeAction(candidate, action))) throw new Error('非法动作，牌局不变');
  const seat = table.seat;
  const remove = (hands, handSeat, id) => hands.map((hand, index) => index === handSeat ? hand.filter(item => item !== id) : hand);
  if (action.kind === 'hand') {
    return nextAfterPlay(table, seat, cardById.get(action.card), remove(table.hands, seat, action.card), [...table.rack]);
  }
  const rack = table.rack.map(id => id === action.take ? action.give : id);
  return nextAfterPlay(table, seat, cardById.get(action.take), remove(table.hands, seat, action.give), rack);
}
