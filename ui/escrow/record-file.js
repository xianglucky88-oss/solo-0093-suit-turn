import { validateEscrowRecord, ESCROW_RECORD_VERSION } from '../../domain/escrow/record.js';

export function saveEscrowRound(spec, tricks) {
  const blob = new Blob([JSON.stringify({
    version: ESCROW_RECORD_VERSION, mode: 'escrow', spec, tricks,
  }, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'escrow-covenant-round.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export async function loadEscrowRound(file) {
  if (!file || file.size > 20000) throw new Error('回顾文件过大或为空');
  const raw = JSON.parse(await file.text());
  const imported = validateEscrowRecord(raw);
  return imported;
}
