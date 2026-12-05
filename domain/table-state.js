import { deal } from './deal.js';
import { openingTrump } from './trump.js';
import { suits } from './suits.js';
import { halfOf, validateContract } from './contract.js';
import { botContract } from './bot-contract.js';
import { normalizeStartingHands } from './hands.js';

function normalizeContracts(goals, hands, contracts) {
  const player = validateContract(goals);
  if (contracts === undefined) {
    return [player, ...hands.slice(1).map(hand => botContract(hand))];
  }
  if (!Array.isArray(contracts) || contracts.length !== 3) {
    throw new Error('三席承诺必须分别给出');
  }
  return contracts.map(validateContract);
}

function normalizeInitialTrump(seed, trump) {
  if (trump === undefined) return Number.isInteger(seed) ? openingTrump(seed) : 'ember';
  if (!suits.includes(trump)) throw new Error('开场主色必须是火、潮、叶之一');
  return trump;
}

export function createTable(seedOrOptions, maybeGoals, maybeOptions = {}) {
  let seed = null;
  let goals;
  let options = {};
  if (seedOrOptions !== null && typeof seedOrOptions === 'object' && !Array.isArray(seedOrOptions)) {
    ({ seed = null, goals, ...options } = seedOrOptions);
  } else {
    seed = seedOrOptions;
    goals = maybeGoals;
    options = maybeOptions ?? {};
  }

  const playerGoals = validateContract(goals);
  const hands = options.hands ? normalizeStartingHands(options.hands) : deal(seed);
  const contracts = normalizeContracts(playerGoals, hands, options.contracts);
  const trump = normalizeInitialTrump(seed, options.trump);
  const variant = options.merge ? 'merge' : 'standard';

  return { seed, hands, contracts, trump, variant, merge:null,
    history:[], trick:[], wins:[[0,0],[0,0],[0,0]], seat:0, scores:null };
}
export function createTableFromHands(hands, goals, options = {}) {
  return createTable({ ...options, hands, goals });
}
export function currentHalf(table) { return halfOf(table.history.length); }
