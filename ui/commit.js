import { validateContract } from '../domain/contract.js';
import { deal } from '../domain/deal.js';
export function readCommit(ui) {
  const seed=ui.seed.valueAsNumber;
  const hand=deal(seed)[0];
  const goals=validateContract([ui.early.valueAsNumber,ui.late.valueAsNumber]);
  return { seed,goals,hand };
}
