import { validateRecord } from '../domain/replay.js';

export function saveRound(round) {
  if (!round) throw new Error('还没有可保存的牌局');
  const { seed, goals, moves } = round;
  const record = { version: 2, seed, goals, moves };
  if (round.firstHalfScores) record.firstHalfScores = round.firstHalfScores;
  if (round.exchange?.result) record.exchange = round.exchange.result;
  if (round.cellSettlement) record.settlement = round.cellSettlement;
  const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'suit-turn-round.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export async function loadRound(file) {
  if (!file || file.size > 100000) throw new Error('回顾文件过大或为空');
  const raw = JSON.parse(await file.text());
  const frames = validateRecord(raw);
  return { frames, raw };
}
