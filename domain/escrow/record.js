import { createEscrowTable } from './table.js';
import { playEscrowTrick, replayEscrow } from './play.js';

export const ESCROW_RECORD_VERSION = 2;

export function escrowRecord(spec, tricks) {
  return { version: ESCROW_RECORD_VERSION, mode: 'escrow', spec, tricks };
}

export function validateEscrowRecord(value) {
  if (value?.version !== ESCROW_RECORD_VERSION || value.mode !== 'escrow' || !Array.isArray(value.tricks)) {
    throw new Error('寄墩赛回顾文件格式有误');
  }
  // 先完整构造开局，确保设定有效；再逐墩重放，非法出牌会在重放中被拒绝。
  createEscrowTable(value.spec);
  if (value.tricks.length > 6) throw new Error('寄墩赛至多六个墩位');
  const frames = replayEscrow(value.spec, value.tricks);
  return { spec: value.spec, tricks: value.tricks, frames };
}
