// 线下赛开赛设置：录入三席各六张互不重复的起手牌、开场主色与前后三墩承诺。
import { suits, suitNames } from '../suits.js';
import { halfLength } from '../contract.js';
import { parseCardId, assertKnownCard } from './cards.js';

export const offlineSeats = ['A', 'B', 'C'];

export function createOfflineMatch(raw) {
  const openingTrump = validateTrump(raw?.openingTrump);
  const hands = validateHands(raw?.hands);
  const pledges = validatePledges(raw?.pledges);
  return {
    openingTrump,
    trump: openingTrump,
    hands,
    played: [[], [], []],
    pledges,
    tricks: [],
    currentTrick: [],
    turn: 0,
    stage: 'playing',
    appeals: [],
    rejectedAppeals: [],
    events: [],
    matching: { assignments: {}, unassigned: [] },
    deductions: [],
    attributedWins: [[0, 0], [0, 0], [0, 0]],
    scores: null,
  };
}

function validateTrump(value) {
  if (!suits.includes(value)) {
    throw new Error(`开场主色须是 ${suits.map(id => suitNames[id]).join('、')} 之一`);
  }
  return value;
}

function validateHands(rawHands) {
  if (!Array.isArray(rawHands) || rawHands.length !== 3) {
    throw new Error('须按 A、B、C 三席录入起手牌');
  }
  const hands = rawHands.map((hand, seat) => {
    if (!Array.isArray(hand) || hand.length !== 6) {
      throw new Error(`${offlineSeats[seat]} 席须录入六张起手牌`);
    }
    return hand.map(parseCardId).map(assertKnownCard);
  });
  const seen = new Set();
  for (const [seat, hand] of hands.entries()) {
    for (const id of hand) {
      if (seen.has(id)) throw new Error(`起手牌互不重复，牌 ${id} 出现了不止一次`);
      seen.add(id);
    }
  }
  if (seen.size !== 18) throw new Error('三席起手牌合起来须是整套 18 张');
  return hands;
}

function validatePledges(rawPledges) {
  if (!Array.isArray(rawPledges) || rawPledges.length !== 3) {
    throw new Error('须按三席分别录入前后半承诺');
  }
  return rawPledges.map((goals, seat) => {
    if (!Array.isArray(goals) || goals.length !== 2 ||
        goals.some(n => !Number.isInteger(n) || n < 0 || n > halfLength)) {
      throw new Error(`${offlineSeats[seat]} 席每半承诺须是 0 至 3 的整数`);
    }
    return [...goals];
  });
}
