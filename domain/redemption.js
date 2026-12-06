import {
  SEATS,
  cellOwner,
  isCellApplicable,
  trickWinningPlay,
  trickWinningSuit,
} from './cells.js';

function cellPriority(cell) {
  return cell.suit === null ? 1 : 0;
}

function compareRedemption(a, b, orderedTricks, cellById) {
  if (a.count !== b.count) return a.count - b.count;
  if (a.restrictedCount !== b.restrictedCount) {
    return a.restrictedCount - b.restrictedCount;
  }

  for (let position = 0; position < orderedTricks.length; position += 1) {
    const left = a.byPosition.get(position);
    const right = b.byPosition.get(position);
    if (Boolean(left) !== Boolean(right)) return left ? 1 : -1;
    if (!left || !right) continue;

    const leftCell = cellById.get(left.cellId);
    const rightCell = cellById.get(right.cellId);
    const leftRestricted = cellPriority(leftCell);
    const rightRestricted = cellPriority(rightCell);
    if (leftRestricted !== rightRestricted) return leftRestricted - rightRestricted;

    const leftSequence = Number.isInteger(leftCell.sequence) ? leftCell.sequence : 0;
    const rightSequence = Number.isInteger(rightCell.sequence) ? rightCell.sequence : 0;
    if (leftSequence !== rightSequence) return rightSequence - leftSequence;
    return String(leftCell.id).localeCompare(String(rightCell.id));
  }
  return 0;
}

/**
 * 在“每墩至多兑现一格、每格至多使用一次”的约束下求最大兑现集合。
 * 先保证兑现格数最多；同数时优先让花色限定格得到匹配，避免通用格提前占走
 * 限定格唯一可完成的墩。结果还按墩顺序和格编号给出确定性审计分配。
 */
export function redeemCells(cells, tricks) {
  if (!Array.isArray(cells) || !Array.isArray(tricks)) {
    throw new Error('兑现结算需要格数组和墩记录数组');
  }
  const cellById = new Map(cells.map(cell => [cell.id, cell]));
  const orderedTricks = tricks.map((trick, position) => ({
    trick,
    position,
    trickIndex: Number.isInteger(trick.index) ? trick.index : position,
    trickNumber: Number.isInteger(trick.trickNumber) ? trick.trickNumber : position + 1,
  }));

  let best = null;
  const current = [];
  const usedCellIds = new Set();

  const evaluate = () => {
    const redemptions = current.map(redemption => ({ ...redemption }));
    const byPosition = new Map(redemptions.map(redemption => [redemption.trickPosition, redemption]));
    const solution = {
      redemptions,
      byPosition,
      count: redemptions.length,
      restrictedCount: redemptions.filter(redemption => redemption.kind === 'suit').length,
    };
    if (!best || compareRedemption(solution, best, orderedTricks, cellById) > 0) best = solution;
  };

  const visitTrick = (position) => {
    if (position === orderedTricks.length) {
      evaluate();
      return;
    }

    const { trick } = orderedTricks[position];

    // 本墩不兑现任何格。
    visitTrick(position + 1);

    const eligible = cells
      .filter(cell => !usedCellIds.has(cell.id) && isCellApplicable(cell, trick))
      .sort((a, b) => {
        const restricted = cellPriority(a) - cellPriority(b);
        if (restricted !== 0) return restricted;
        const sequence = (Number.isInteger(a.sequence) ? a.sequence : 0)
          - (Number.isInteger(b.sequence) ? b.sequence : 0);
        if (sequence !== 0) return sequence;
        return String(a.id).localeCompare(String(b.id));
      });

    for (const cell of eligible) {
      const winningPlay = trickWinningPlay(trick);
      const winningSuit = trickWinningSuit(trick);
      const redemption = {
        cellId: cell.id,
        cellOwner: cellOwner(cell),
        cellSuit: cell.suit ?? null,
        kind: cell.suit === null ? 'any' : 'suit',
        trickPosition: position,
        trickIndex: orderedTricks[position].trickIndex,
        trickNumber: orderedTricks[position].trickNumber,
        winner: trick.winner,
        winningSuit,
        cardId: winningPlay?.card?.id ?? null,
        card: winningPlay?.card ? { ...winningPlay.card } : null,
      };

      usedCellIds.add(cell.id);
      current.push(redemption);
      visitTrick(position + 1);
      current.pop();
      usedCellIds.delete(cell.id);
    }
  };

  visitTrick(0);

  const redemptions = best.redemptions.sort((a, b) => a.trickPosition - b.trickPosition);
  const matchedCellIds = new Set(redemptions.map(redemption => redemption.cellId));
  const matchedPositions = new Set(redemptions.map(redemption => redemption.trickPosition));

  const redeemedBySeat = SEATS.map(seat => redemptions.filter(r => r.cellOwner === seat).length);
  const unmatchedCells = cells
    .filter(cell => !matchedCellIds.has(cell.id))
    .map(cell => ({ id: cell.id, owner: cellOwner(cell), suit: cell.suit ?? null }));
  const unmatchedTricks = orderedTricks
    .filter((_, position) => !matchedPositions.has(position))
    .map(({ trick, position, trickIndex, trickNumber }) => ({
      trickPosition: position,
      trickIndex,
      trickNumber,
      winner: trick.winner,
      winningSuit: trickWinningSuit(trick),
    }));

  return {
    redemptions,
    redeemedBySeat,
    matchedCellIds: [...matchedCellIds],
    unmatchedCells,
    unmatchedTricks,
    maximumRedeemed: redemptions.length,
  };
}

export const matchCellsToTricks = redeemCells;
