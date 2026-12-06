import { SEATS, cellOwner } from './cells.js';
import { redeemCells } from './redemption.js';

export function scoreLockedHalf(contracts, wins, half = 0) {
  if (!Array.isArray(contracts) || contracts.length !== SEATS.length) {
    throw new Error('需要三席契约');
  }
  return contracts.map((goals, seat) => {
    const goal = goals?.[half];
    const actual = wins?.[seat]?.[half] ?? 0;
    if (!Number.isInteger(goal) || goal < 0 || goal > 3) {
      throw new Error(`第 ${seat + 1} 席的第 ${half + 1} 半局承诺非法`);
    }
    return actual + (actual === goal ? 4 : -2 * Math.abs(actual - goal));
  });
}

export function scoreCellHalf({ cells, tricks, wins = null }) {
  const redemption = redeemCells(cells, tricks);
  const seats = SEATS.map(seat => {
    const heldCells = cells.filter(cell => cellOwner(cell) === seat);
    const seatRedemptions = redemption.redemptions.filter(r => r.cellOwner === seat);
    const actualWins = wins
      ? Number(wins[seat]?.[1] ?? 0)
      : tricks.filter(trick => trick.winner === seat).length;
    const redeemedCount = seatRedemptions.length;
    const unredeemedCells = heldCells.length - redeemedCount;
    const unmatchedWins = actualWins - redeemedCount;
    const exactAndAllRedeemed = heldCells.length === actualWins
      && redeemedCount === heldCells.length
      && heldCells.length === actualWins;
    const bonus = exactAndAllRedeemed ? 4 : 0;
    const penalty = -2 * (unredeemedCells + unmatchedWins);
    const score = actualWins + penalty + bonus;

    return {
      seat,
      actualWins,
      cellCount: heldCells.length,
      redeemedCount,
      unredeemedCells,
      unmatchedWins,
      exactAndAllRedeemed,
      bonus,
      penalty,
      score,
      redemptions: seatRedemptions,
      unredeemedCellIds: heldCells
        .filter(cell => !seatRedemptions.some(r => r.cellId === cell.id))
        .map(cell => cell.id),
      unmatchedTrickNumbers: redemption.unmatchedTricks
        .filter(trick => trick.winner === seat)
        .map(trick => trick.trickNumber),
    };
  });

  return {
    redemption,
    seats,
    scores: seats.map(seat => seat.score),
  };
}

export function combineHalfScores(firstHalfScores, cellHalf) {
  return SEATS.map(seat => firstHalfScores[seat] + cellHalf.seats[seat].score);
}

export function buildSettlementAudit({ table, exchangeResult, firstHalfScores, cellHalf }) {
  const totals = combineHalfScores(firstHalfScores, cellHalf);
  return {
    version: 2,
    seed: table.seed,
    contracts: table.contracts,
    firstHalf: {
      half: 0,
      wins: table.wins.map(counts => counts[0]),
      scores: firstHalfScores,
      locked: true,
    },
    exchange: exchangeResult ? {
      objective: exchangeResult.objective,
      seatOrder: exchangeResult.seatOrder,
      maxHeld: exchangeResult.maxHeld,
      transfers: exchangeResult.transfers,
      ownershipAfter: exchangeResult.ownership,
      cells: exchangeResult.cells,
      candidates: exchangeResult.candidates,
      quotes: exchangeResult.quotes,
    } : null,
    secondHalf: {
      half: 1,
      wins: table.wins.map(counts => counts[1]),
      seats: cellHalf.seats,
      scores: cellHalf.scores,
    },
    totals,
  };
}
