import { suits, suitNames } from './suits.js';

export const SEATS = Object.freeze([0, 1, 2]);
export const MAX_CELLS_PER_SEAT = 3;

const SUIT_ALIASES = new Map([
  ...suits.map(suit => [suit, suit]),
  ['any', null],
  ['*', null],
  ['all', null],
  ['通用', null],
  ['任意', null],
  ...Object.entries(suitNames).map(([id, name]) => [name, id]),
]);

export function normalizeCellSuit(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') throw new Error('格的花色必须是花色标识或 null');
  if (SUIT_ALIASES.has(value)) return SUIT_ALIASES.get(value);
  throw new Error(`非法的限定花色：${value}`);
}

export function cellOwner(cell) {
  return Number(cell.owner ?? cell.currentOwner ?? cell.initialOwner);
}

export function createCells(contracts, suitSpecs) {
  if (!Array.isArray(contracts) || contracts.length !== SEATS.length) {
    throw new Error('需要三席的前后半承诺');
  }
  const cells = [];
  contracts.forEach((goals, seat) => {
    const count = goals?.[1];
    if (!Number.isInteger(count) || count < 0 || count > 3) {
      throw new Error('下半场承诺格数须是 0 至 3 的整数');
    }
    const specs = suitSpecs?.[seat];
    if (specs !== undefined && specs !== null && (!Array.isArray(specs) || specs.length !== count)) {
      throw new Error(`第 ${seat + 1} 席的格花色规格数量必须等于承诺格数`);
    }
    for (let index = 0; index < count; index += 1) {
      const suit = normalizeCellSuit(specs?.[index] ?? null);
      cells.push(Object.freeze({
        id: `cell-${seat}-${index + 1}`,
        initialOwner: seat,
        owner: seat,
        suit,
        sequence: cells.length,
        localIndex: index,
      }));
    }
  });
  return cells;
}

export function normalizeCells(inputCells) {
  if (!Array.isArray(inputCells)) throw new Error('履约格必须是数组');
  const ids = new Set();
  return inputCells.map((raw, index) => {
    const id = String(raw?.id ?? `cell-${index + 1}`);
    if (ids.has(id)) throw new Error(`履约格编号重复：${id}`);
    ids.add(id);
    const initialOwner = Number(raw.initialOwner ?? raw.owner);
    const owner = Number(raw.owner ?? raw.currentOwner ?? initialOwner);
    if (!SEATS.includes(initialOwner) || !SEATS.includes(owner)) {
      throw new Error(`格 ${id} 的席位非法`);
    }
    return {
      id,
      initialOwner,
      owner,
      suit: normalizeCellSuit(raw.suit ?? null),
      sequence: Number.isInteger(raw.sequence) ? raw.sequence : index,
      localIndex: Number.isInteger(raw.localIndex) ? raw.localIndex : index,
    };
  });
}

export function countOwners(cells) {
  const counts = [0, 0, 0];
  for (const cell of cells) counts[cellOwner(cell)] += 1;
  return counts;
}

export function applyTransfers(cells, transfers) {
  const ownerById = new Map(cells.map(cell => [cell.id, cellOwner(cell)]));
  for (const transfer of transfers) ownerById.set(transfer.cellId, transfer.toSeat);
  return cells.map(cell => ({ ...cell, owner: ownerById.get(cell.id) }));
}

export function trickWinningPlay(trick) {
  return trick?.cards?.find(play => play.seat === trick.winner) ?? null;
}

export function trickWinningSuit(trick) {
  return trick?.nextTrump ?? trickWinningPlay(trick)?.card?.suit ?? null;
}

export function isCellApplicable(cell, trick, owner = cellOwner(cell)) {
  if (trick?.winner !== owner) return false;
  const winningSuit = trickWinningSuit(trick);
  return cell.suit === null || cell.suit === winningSuit;
}
