import {
  SEATS,
  MAX_CELLS_PER_SEAT,
  normalizeCells,
  cellOwner,
  countOwners,
  applyTransfers,
} from './cells.js';

const ROLE_ALIASES = new Map([
  ['out', 'out'], ['sell', 'out'], ['transfer', 'out'], ['offer', 'out'],
  ['转出', 'out'], ['出让', 'out'], ['出让格', 'out'],
  ['in', 'in'], ['buy', 'in'], ['receive', 'in'], ['proposal', 'in'],
  ['accept', 'in'], ['接', 'in'], ['转入', 'in'], ['提案', 'in'], ['可接', 'in'],
]);

function asArray(value) {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function firstDefined(object, keys) {
  for (const key of keys) {
    if (object[key] !== undefined && object[key] !== null) return object[key];
  }
  return undefined;
}

function normalizeRole(rawRole, fallback) {
  const value = String(rawRole ?? fallback ?? '').trim().toLowerCase();
  const role = ROLE_ALIASES.get(value);
  if (!role) throw new Error(`未知报价方向：${String(rawRole ?? fallback)}`);
  return role;
}

function normalizeAcceptSeats(raw, role) {
  let value = firstDefined(raw, [
    'acceptSeats', 'counterpartSeats', 'counterparts', 'partners', 'acceptableSeats', 'accept',
  ]);
  if (value === undefined) {
    value = role === 'out' ? firstDefined(raw, ['toSeat', 'to', 'targetSeat'])
      : firstDefined(raw, ['fromSeat', 'from', 'ownerSeat']);
  }
  const seats = [...new Set(asArray(value).map(Number))];
  if (seats.some(seat => !SEATS.includes(seat))) {
    throw new Error('报价附带的可接受对席必须是 0、1、2');
  }
  return seats.sort((a, b) => a - b);
}

function normalizeQuote(raw, { reportSeat, roleFallback, index, order }) {
  const seat = Number(firstDefined(raw, ['seat', 'issuerSeat']) ?? reportSeat);
  if (!SEATS.includes(seat)) throw new Error('报价所属席位必须是 0、1、2');

  const cellReference = firstDefined(raw, ['cellId', 'cell', 'cellRef', 'targetCellId']);
  const cellId = typeof cellReference === 'object' && cellReference !== null
    ? String(cellReference.id)
    : String(cellReference ?? '');
  if (!cellId) throw new Error('每条报价都必须指定同一格编号');

  const price = firstDefined(raw, ['price', 'quote', 'amount', 'bid', 'value']);
  if (!Number.isSafeInteger(price)) throw new Error(`格 ${cellId} 的报价必须是安全整数`);

  const role = normalizeRole(raw.role ?? raw.direction ?? raw.side, roleFallback);
  const id = String(firstDefined(raw, ['id', 'quoteId', 'orderId'])
    ?? `${seat}-${role}-${index + 1}`);

  return {
    id,
    seat,
    cellId,
    role,
    price,
    acceptSeats: normalizeAcceptSeats(raw, role),
    order,
  };
}

/**
 * 将三席密封报告归一化为带全局先后顺序的报价列表。
 * 席位顺序默认是赛前公布的 [0, 1, 2]；每份报告内先列转出格，再列可接提案。
 */
export function normalizeReports(reports, seatOrder = SEATS) {
  const order = [...seatOrder];
  if (order.length !== SEATS.length || new Set(order).size !== SEATS.length
    || order.some(seat => !SEATS.includes(seat))) {
    throw new Error('席位顺序必须是 0、1、2 的一个排列');
  }
  if (!Array.isArray(reports)) throw new Error('密封报告必须是数组');

  const reportBySeat = new Map();
  for (const report of reports) {
    const seat = Number(report?.seat);
    if (!SEATS.includes(seat)) throw new Error('每份密封报告都必须有合法席位');
    if (reportBySeat.has(seat)) throw new Error(`第 ${seat} 席提交了多份密封报告`);
    reportBySeat.set(seat, report);
  }

  const quotes = [];
  const quoteIds = new Set();
  let sequence = 0;
  for (const seat of order) {
    const report = reportBySeat.get(seat) ?? { seat };
    let rawQuotes = [];
    if (Array.isArray(report.quotes)) {
      rawQuotes = report.quotes.map(raw => ({ ...raw, role: raw.role ?? raw.direction ?? raw.side }));
    } else {
      const outgoing = [
        ...asArray(report.outgoing),
        ...asArray(report.offers),
        ...asArray(report.transfers),
        ...asArray(report.sell),
      ];
      const incoming = [
        ...asArray(report.incoming),
        ...asArray(report.proposals),
        ...asArray(report.requests),
        ...asArray(report.buy),
      ];
      rawQuotes = [
        ...outgoing.map(raw => ({ ...raw, role: 'out' })),
        ...incoming.map(raw => ({ ...raw, role: 'in' })),
      ];
    }

    rawQuotes.forEach((raw, index) => {
      const quote = normalizeQuote(raw, { reportSeat: seat, roleFallback: raw.role, index, order: sequence });
      sequence += 1;
      if (quoteIds.has(quote.id)) throw new Error(`报价编号重复：${quote.id}`);
      quoteIds.add(quote.id);
      quotes.push(quote);
    });
  }
  return { quotes, seatOrder: order };
}

export function buildCandidates(quotes, cells) {
  const cellById = new Map(cells.map(cell => [cell.id, cell]));
  for (const quote of quotes) {
    if (!cellById.has(quote.cellId)) {
      throw new Error(`报价 ${quote.id} 引用了不存在的格：${quote.cellId}`);
    }
  }

  const candidates = [];
  for (const seller of quotes.filter(quote => quote.role === 'out')) {
    const cell = cellById.get(seller.cellId);
    if (cellOwner(cell) !== seller.seat) {
      throw new Error(`转出报价 ${seller.id} 只能出让本席开局持有的格 ${seller.cellId}`);
    }
    for (const buyer of quotes.filter(quote => quote.role === 'in')) {
      if (buyer.cellId !== seller.cellId || buyer.seat === seller.seat) continue;
      if (buyer.price !== seller.price) continue;
      if (!seller.acceptSeats.includes(buyer.seat)) continue;
      if (!buyer.acceptSeats.includes(seller.seat)) continue;
      candidates.push({
        id: `match:${seller.id}:${buyer.id}`,
        cellId: seller.cellId,
        fromSeat: seller.seat,
        toSeat: buyer.seat,
        price: seller.price,
        sellerQuoteId: seller.id,
        buyerQuoteId: buyer.id,
        sellerOrder: seller.order,
        buyerOrder: buyer.order,
      });
    }
  }
  return candidates;
}

function solutionQuoteSet(transfers) {
  return new Set(transfers.flatMap(transfer => [transfer.sellerQuoteId, transfer.buyerQuoteId]));
}

function compareSolutions(candidate, best, quotes) {
  if (candidate.transfers.length !== best.transfers.length) {
    return candidate.transfers.length - best.transfers.length;
  }
  if (candidate.priceSum !== best.priceSum) return candidate.priceSum - best.priceSum;

  const candidateQuotes = candidate.quoteIds;
  const bestQuotes = best.quoteIds;
  for (const quote of quotes) {
    const inCandidate = candidateQuotes.has(quote.id);
    const inBest = bestQuotes.has(quote.id);
    if (inCandidate !== inBest) return inCandidate ? 1 : -1;
  }

  const candidateKey = candidate.transfers.map(transfer => transfer.id).sort().join('|');
  const bestKey = best.transfers.map(transfer => transfer.id).sort().join('|');
  return candidateKey.localeCompare(bestKey);
}

export function optimizeTransfers(cells, candidates, quotes, { maxHeld = MAX_CELLS_PER_SEAT } = {}) {
  const candidatesByCell = new Map(cells.map(cell => [cell.id, []]));
  for (const candidate of candidates) {
    if (!candidatesByCell.has(candidate.cellId)) {
      throw new Error(`候选转签引用了不存在的格：${candidate.cellId}`);
    }
    candidatesByCell.get(candidate.cellId).push(candidate);
  }

  const initialCounts = countOwners(cells);
  const counts = [...initialCounts];
  const chosen = [];
  let best = null;

  const evaluate = () => {
    if (counts.some(count => count > maxHeld)) return;
    const transfers = chosen.map(candidate => ({ ...candidate }));
    const solution = {
      transfers,
      count: transfers.length,
      priceSum: transfers.reduce((sum, transfer) => sum + transfer.price, 0),
      quoteIds: solutionQuoteSet(transfers),
    };
    if (!best || compareSolutions(solution, best, quotes) > 0) best = solution;
  };

  const visitCell = (cellIndex) => {
    if (cellIndex === cells.length) {
      evaluate();
      return;
    }
    const cellId = cells[cellIndex].id;

    // 该格不成交。
    visitCell(cellIndex + 1);

    for (const candidate of candidatesByCell.get(cellId) ?? []) {
      counts[candidate.fromSeat] -= 1;
      counts[candidate.toSeat] += 1;
      chosen.push(candidate);
      visitCell(cellIndex + 1);
      chosen.pop();
      counts[candidate.toSeat] -= 1;
      counts[candidate.fromSeat] += 1;
    }
  };

  visitCell(0);
  return best ?? { transfers: [], count: 0, priceSum: 0, quoteIds: new Set() };
}

export function resolveCellExchange(input = {}) {
  const cells = normalizeCells(input.cells);
  const { quotes, seatOrder } = normalizeReports(input.reports ?? input.reportList ?? [], input.seatOrder);
  const candidates = buildCandidates(quotes, cells);
  const solution = optimizeTransfers(cells, candidates, quotes, {
    maxHeld: Number.isInteger(input.maxHeld) ? input.maxHeld : MAX_CELLS_PER_SEAT,
  });
  const selectedIds = new Set(solution.transfers.map(transfer => transfer.id));
  const finalCells = applyTransfers(cells, solution.transfers);

  return {
    version: 1,
    seatOrder,
    maxHeld: input.maxHeld ?? MAX_CELLS_PER_SEAT,
    initialCells: cells,
    cells: finalCells,
    ownership: countOwners(finalCells),
    transfers: solution.transfers,
    objective: {
      tradedCells: solution.count,
      priceSum: solution.priceSum,
    },
    candidates: candidates.map(candidate => ({ ...candidate, selected: selectedIds.has(candidate.id) })),
    quotes: quotes.map(({ order, ...quote }) => ({ ...quote, order })),
    tieBreakOrder: ['成交格数降序', '成交报价总和降序', '席位顺序与提案先后形成的更早报价优先'],
  };
}
