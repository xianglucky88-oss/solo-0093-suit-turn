// 兼容入口：双印记牌局回顾的常用命名别名。主实现位于 ./dual-ledger.js。
export * from './dual-ledger.js';

export {
  resolveDualLedger as reviewDualMarkRecord,
  resolveDualLedger as solveDualMarkRecord,
  resolveDualLedger as reviewDualRecord,
  resolveDualLedger as solveDualRecord,
  resolveDualLedger as reviewDualLedger,
  resolveDualLedger as solveDualLedger,
  resolveDualLedgerText as reviewDualMarkText,
} from './dual-ledger.js';
