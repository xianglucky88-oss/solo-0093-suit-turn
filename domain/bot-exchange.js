import { createCells } from './cells.js';
import { suits } from './suits.js';

/**
 * 为半场交换准备三席的初始格。玩家格默认通用，可在界面中改成限定花色；
 * 电脑格按牌种确定性地获得若干花色限定，保证同种牌种的演示可复现。
 */
export function createHalfCells(table) {
  const specs = table.contracts.map((goals, seat) => Array.from({ length: goals[1] }, (_, index) => {
    if (seat === 0) return null;
    const pattern = (table.seed + seat * 13 + index * 7) % 4;
    if (pattern !== 0) return null;
    return suits[(table.seed + seat + index) % suits.length];
  }));
  return createCells(table.contracts, specs);
}

/**
 * 电脑的密封报告：电脑愿意把自己的格转给玩家，并对玩家的格给出同价接取提案。
 * 报价固定为 2，便于界面默认值与领域演示保持一致；所有报告仍经过同一套配对优化。
 */
export function createBotExchangeReports({ cells } = {}) {
  return [1, 2].map(seat => ({
    seat,
    outgoing: cells
      .filter(cell => cell.initialOwner === seat)
      .map(cell => ({
        id: `bot-${seat}-out-${cell.id}`,
        cellId: cell.id,
        price: 2,
        acceptSeats: [0],
      })),
    incoming: cells
      .filter(cell => cell.initialOwner === 0)
      .map(cell => ({
        id: `bot-${seat}-in-${cell.id}`,
        cellId: cell.id,
        price: 2,
        acceptSeats: [0],
      })),
  }));
}
