import { eligibleFor, escrowHalf } from './rules.js';

// 一个寄存墩可由哪些普通胜墩领回：必须更晚、资格（同色或同奇偶）、截止墩号、剩余额度。
function candidateWins(escrow, normalTricks, deadlines, remaining) {
  return normalTricks.filter(win => win.trick > escrow.sourceTrick
    && win.trick <= deadlines[escrow.suit]
    && eligibleFor(win, escrow) && remaining[win.trick] >= escrow.cost);
}

/*
 * 逐来源墩做回溯，按题给优先级找最优归属：
 * 1. 最大化已领回的寄存墩数；
 * 2. 优先兑现时间最早的来源墩（来源顺序上尽量不空缺）；
 * 3. 按来源顺序优先使用墩号最早的合格普通胜墩。
 * 每个寄存墩要么不领回，要么由一个胜墩足额领走；一个胜墩的额度可分给多项。
 */
function bestAssignment(escrows, normalTricks, deadlines) {
  const remaining = Object.fromEntries(normalTricks.map(win => [win.trick, win.card.rank]));
  let best = { claims: [], count: -1 };

  function compare(candidate) {
    if (candidate.count !== best.count) return candidate.count > best.count;
    const byEscrow = id => candidate.claims.find(claim => claim.escrowId === id)?.trick ?? null;
    const bestByEscrow = id => best.claims.find(claim => claim.escrowId === id)?.trick ?? null;
    for (const escrow of escrows) {
      const a = byEscrow(escrow.id);
      const b = bestByEscrow(escrow.id);
      if (a === null && b !== null) return false;
      if (a !== null && b === null) return true;
      if (a !== b) return a < b;
    }
    return false;
  }

  function visit(index, claims) {
    if (index === escrows.length) {
      const candidate = { claims: [...claims], count: claims.length };
      if (compare(candidate)) best = candidate;
      return;
    }
    const escrow = escrows[index];
    const options = candidateWins(escrow, normalTricks, deadlines, remaining)
      .sort((a, b) => a.trick - b.trick);
    // 先尝试领回（按胜墩墩号从早到晚），再尝试空置；剪枝：剩余项全领也超不过当前最优。
    for (const win of options) {
      remaining[win.trick] -= escrow.cost;
      claims.push({ escrowId: escrow.id, trick: win.trick, seat: win.seat });
      visit(index + 1, claims);
      claims.pop();
      remaining[win.trick] += escrow.cost;
    }
    if (claims.length + (escrows.length - index - 1) >= best.count) visit(index + 1, claims);
  }

  visit(0, []);
  return best.claims;
}

// 每次新增普通胜墩后，用截至当前全部普通胜墩整体重排尚未封盘的归属。
export function reconcileClaims(escrows, normalTricks, deadlines) {
  return bestAssignment(escrows, normalTricks, deadlines);
}

export function rebuildWins(normalTricks, claims, escrows) {
  const wins = [[0, 0], [0, 0], [0, 0]];
  for (const win of normalTricks) {
    wins[win.seat][escrowHalf(win.trick)] += 1;
  }
  const escrowById = new Map(escrows.map(escrow => [escrow.id, escrow]));
  for (const claim of claims) {
    const escrow = escrowById.get(claim.escrowId);
    wins[claim.seat][escrowHalf(escrow.sourceTrick)] += 1;
  }
  return wins;
}

// 截止墩号已过且仍未领回的寄存墩封盘作废；已领回的归属不再受后续墩影响。
export function sealedEscrows(escrows, claims, deadlines, latestTrick) {
  const claimed = new Set(claims.map(claim => claim.escrowId));
  return escrows.filter(escrow => deadlines[escrow.suit] < latestTrick && !claimed.has(escrow.id));
}
