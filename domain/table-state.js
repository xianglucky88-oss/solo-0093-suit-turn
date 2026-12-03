import { deal } from './deal.js';
import { openingTrump } from './trump.js';
import { halfOf, validateContract } from './contract.js';
import { botContract } from './bot-contract.js';
export function createTable(seed, goals) {
  const player = validateContract(goals);
  const hands = deal(seed);
  return { seed, hands, contracts:[player, ...hands.slice(1).map(botContract)], trump:openingTrump(seed),
    history:[], trick:[], wins:[[0,0],[0,0],[0,0]], seat:0, scores:null };
}
export function currentHalf(table) { return halfOf(table.history.length); }
