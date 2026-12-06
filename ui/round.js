import { createTable } from '../domain/table-state.js';
import { playCard } from '../domain/tricks.js';
import { chooseCard } from '../domain/bot-turn.js';
import { normalizeCellSuit } from '../domain/cells.js';
import { resolveCellExchange } from '../domain/exchange.js';
import { createHalfCells, createBotExchangeReports } from '../domain/bot-exchange.js';
import { scoreLockedHalf, scoreCellHalf, combineHalfScores } from '../domain/cell-scoring.js';
import { createHumanDraft, draftToHumanReport } from './exchange-draft.js';

export function startRound({ seed, goals }) {
  const table = createTable(seed, goals);
  return {
    seed,
    goals,
    moves: [],
    table,
    phase: 'first',
    exchange: null,
    firstHalfScores: null,
    cellSettlement: null,
  };
}

function advanceBots(table, { stopAtHalf = false } = {}) {
  const ids = [];
  while (!table.scores && table.seat !== 0) {
    if (stopAtHalf && table.history.length >= 3) break;
    const { id } = chooseCard(table);
    ids.push(id);
    table = playCard(table, id);
    if (stopAtHalf && table.history.length === 3) break;
  }
  return { table, ids };
}

export function finalizeRound(round) {
  const result = round.exchange?.result;
  if (!result) throw new Error('半场交换尚未确认，不能结算下半场格约');
  const cellSettlement = scoreCellHalf({
    cells: result.cells,
    tricks: round.table.history.slice(3),
    wins: round.table.wins,
  });
  const totals = combineHalfScores(round.firstHalfScores, cellSettlement);
  return {
    ...round,
    cellSettlement,
    phase: 'finished',
    table: { ...round.table, scores: totals },
  };
}

export function playerMove(round, id) {
  if (round.phase === 'exchange' || round.phase === 'exchange-result') {
    throw new Error('请先完成第三墩后的履约格交换');
  }
  if (round.table.scores) throw new Error('这一局已经结约');

  const played = playCard(round.table, id);
  const stopAtHalf = round.phase === 'first';
  const { table, ids } = advanceBots(played, { stopAtHalf });
  const next = {
    ...round,
    table,
    moves: [...round.moves, id, ...ids],
  };

  if (round.phase === 'first' && table.history.length === 3) {
    const cells = createHalfCells(table);
    return {
      ...next,
      phase: 'exchange',
      firstHalfScores: scoreLockedHalf(table.contracts, table.wins, 0),
      exchange: {
        status: 'draft',
        cells,
        draft: createHumanDraft(cells),
        result: null,
      },
    };
  }

  if (table.scores) return finalizeRound(next);
  return next;
}

export function confirmExchange(round, draft) {
  if (round.phase !== 'exchange' || !round.exchange?.cells) {
    throw new Error('当前不在半场密封报价阶段');
  }

  const suitByCell = new Map((draft.own ?? []).map(row => [row.cellId, row.suit]));
  const cells = round.exchange.cells.map(cell => (
    cell.initialOwner === 0 && suitByCell.has(cell.id)
      ? { ...cell, suit: normalizeCellSuit(suitByCell.get(cell.id)) }
      : cell
  ));
  const humanReport = draftToHumanReport(draft);
  const botReports = createBotExchangeReports({ cells });
  const result = resolveCellExchange({ cells, reports: [humanReport, ...botReports] });

  return {
    ...round,
    phase: 'exchange-result',
    exchange: {
      ...round.exchange,
      status: 'matched',
      cells,
      draft,
      result,
    },
  };
}

export function reviseExchange(round) {
  if (round.phase !== 'exchange-result') throw new Error('只能在确认配签后修改报价');
  return { ...round, phase: 'exchange' };
}

export function enterSecondHalf(round) {
  if (round.phase !== 'exchange-result' || !round.exchange?.result) {
    throw new Error('请先确认交换配签结果');
  }
  const advanced = { ...round, phase: 'second' };
  const { table, ids } = advanceBots(advanced.table);
  const next = { ...advanced, table, moves: [...round.moves, ...ids] };
  return table.scores ? finalizeRound(next) : next;
}
