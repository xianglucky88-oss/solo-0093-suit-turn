import { createTable } from '../domain/table-state.js';
import { playCard } from '../domain/tricks.js';
import { playMergePair } from '../domain/merge.js';
import { playBots } from '../domain/bot-turn.js';
export function startRound({seed,goals,hands,contracts,trump,merge=true}) {
  const table=createTable(seed,goals,{merge,hands,contracts,trump});
  return { seed,goals,moves:[],table,initialHands:table.hands.map(hand => [...hand]) };
}
export function playerMove(round,id) {
  const played=playCard(round.table,id);
  const { table,actions }=playBots(played);
  return { ...round,table,moves:[...round.moves,id,...actions] };
}
export function playerMerge(round,pair) {
  const played=playMergePair(round.table,pair);
  const { table,actions }=playBots(played);
  return { ...round,table,moves:[...round.moves,pair,...actions] };
}
