import { scoreContracts } from '../scoring.js';
import { escrowHalf } from './rules.js';

function halfPoints(goal, actual) {
  return actual + (actual === goal ? 4 : -2 * Math.abs(actual - goal));
}

// 寄墩赛三席起手牌均由开局设定公开录入，没有暗牌；视图直接给出完整状态。
export function escrowPublicView(table) {
  const latest = table.history.length;
  const claimed = new Map(table.claims.map(claim => [claim.escrowId, claim]));
  const escrows = table.escrows.map(escrow => {
    const claim = claimed.get(escrow.id) ?? null;
    const deadline = table.deadlines[escrow.suit];
    let status = 'open';
    if (claim) status = 'claimed';
    else if (deadline < latest) status = 'void';
    return { ...escrow, deadline, status, claim };
  });
  const halfScores = table.contracts.map((goals, seat) => goals.map((goal, half) =>
    halfPoints(goal, table.wins[seat][half])));
  return {
    hands: table.hands,
    contracts: table.contracts,
    openingTrump: table.openingTrump,
    trump: table.trump,
    lead: table.lead,
    seat: table.seat,
    trick: table.trick,
    nextTrick: table.nextTrick,
    history: table.history,
    escrows,
    normalTricks: table.normalTricks,
    claims: table.claims,
    deadlines: table.deadlines,
    wins: table.wins,
    halfScores,
    scores: table.scores ?? scoreContracts(table.contracts, table.wins),
    finished: Boolean(table.scores),
    escrowHalf: escrowHalf,
  };
}
