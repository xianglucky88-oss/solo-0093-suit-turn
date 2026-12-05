import { validateRecord } from '../domain/replay.js';
export function saveRound(round) {
  const { seed,goals,moves }=round;
  const blob=new Blob([JSON.stringify({version:1,seed,goals,moves},null,2)],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='suit-turn-round.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
export async function loadRound(file) {
  if (!file || file.size>12000) throw new Error('回顾文件过大或为空');
  const raw=JSON.parse(await file.text());
  if (raw && Array.isArray(raw.history) && Array.isArray(raw.ownHand)) {
    return { practiceInput: raw };
  }
  const frames=validateRecord(raw);
  return { frames, raw };
}
