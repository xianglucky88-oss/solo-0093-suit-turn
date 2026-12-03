import { createTable } from '../domain/table-state.js';
import { playCard } from '../domain/tricks.js';
import { playBots } from '../domain/bot-turn.js';
export function startRound({seed,goals}) { return { seed,goals,moves:[],table:createTable(seed,goals) }; }
export function playerMove(round,id) {
  const played=playCard(round.table,id);
  const { table,ids }=playBots(played);
  return { ...round,table,moves:[...round.moves,id,...ids] };
}
