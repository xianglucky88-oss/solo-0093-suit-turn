import { cardById } from '../deck.js';
import { suits } from '../suits.js';

export const escrowSeatNames = ['A', 'B', 'C'];
const defaultDeadlines = Object.fromEntries(suits.map(suit => [suit, 6]));

export function validateHands(hands) {
  if (!Array.isArray(hands) || hands.length !== 3 || !hands.every(hand => Array.isArray(hand) && hand.length === 6)) {
    throw new Error('须提供三席各六张的完整起手牌');
  }
  const seen = new Set();
  const normalized = hands.map(hand => hand.map(id => {
    if (typeof id !== 'string' || !cardById.has(id)) throw new Error(`未知牌张：${id}`);
    if (seen.has(id)) throw new Error(`牌张重复：${id}`);
    seen.add(id);
    return id;
  }));
  if (seen.size !== 18) throw new Error('寄墩赛须使用一副完整的十八张牌');
  return normalized;
}

export function validatePledges(contracts) {
  if (!Array.isArray(contracts) || contracts.length !== 3
    || !contracts.every(goals => Array.isArray(goals) && goals.length === 2
      && goals.every(n => Number.isInteger(n) && n >= 0 && n <= 3))) {
    throw new Error('各席须给出上、下半局两个 0 至 3 的整数承诺');
  }
  return contracts.map(goals => [...goals]);
}

export function validateTrump(trump) {
  if (!suits.includes(trump)) throw new Error('开局主色须是火、潮或叶');
  return trump;
}

export function validateDeadlines(deadlines) {
  const result = { ...defaultDeadlines };
  if (deadlines === undefined || deadlines === null) return result;
  for (const suit of suits) {
    if (deadlines[suit] === undefined) continue;
    const value = deadlines[suit];
    if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('最后领回墩号须是 1 至 6 的整数');
    result[suit] = value;
  }
  return result;
}

export function createEscrowTable(spec) {
  if (!spec || typeof spec !== 'object') throw new Error('缺少寄墩赛开局设定');
  const hands = validateHands(spec.hands);
  const contracts = validatePledges(spec.contracts);
  const openingTrump = validateTrump(spec.openingTrump);
  const deadlines = validateDeadlines(spec.deadlines);
  return {
    mode: 'escrow',
    hands,
    contracts,
    openingTrump,
    trump: openingTrump,
    lead: 0,
    seat: 0,
    trick: [],
    nextTrick: 1,
    history: [],
    escrows: [],
    normalTricks: [],
    claims: [],
    deadlines,
    wins: [[0, 0], [0, 0], [0, 0]],
    scores: null,
  };
}
