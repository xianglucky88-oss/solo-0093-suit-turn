import { createTable } from '../domain/table-state.js';
import { playCard } from '../domain/tricks.js';
import { legalCards } from '../domain/legal-cards.js';

/**
 * A deterministic public state at the fourth-trick lead from seed 718.
 * The practice solver itself never receives the seed or opponent hands;
 * this helper is only used by local checks, fixtures and the command-line demo.
 */
export function findSamplePractice(seed = 718, goals = [1, 1]) {
  const start = createTable(seed, goals);
  let found = null;

  function visit(table, moves) {
    if (found) return;
    if (table.history.length === 3) {
      if (table.seat === 0 && table.trick.length === 0) found = { table, moves };
      return;
    }
    const choices = legalCards(table.hands[table.seat], table.trick);
    for (const card of choices) {
      visit(playCard(table, card.id), [...moves, card.id]);
      if (found) return;
    }
  }

  visit(start, []);
  if (!found) throw new Error('未找到第四墩本席领出的样本局面');
  return found;
}

export function findSamplePracticeTable(seed = 718, goals = [1, 1]) {
  return findSamplePractice(seed, goals).table;
}
