import { validateRecord } from '../domain/replay.js';
export function saveRound(round) {
  const record = {
    version: 2,
    mode: 'merge',
    seed: round.seed,
    goals: round.goals,
    hands: round.initialHands,
    moves: round.moves,
  };
  const blob=new Blob([JSON.stringify(record,null,2)],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='suit-turn-merge-round.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
export async function loadRound(file) {
  if (!file || file.size>12000) throw new Error('回顾文件过大或为空');
  const raw=JSON.parse(await file.text());
  const frames=validateRecord(raw);
  return { frames, raw };
}
