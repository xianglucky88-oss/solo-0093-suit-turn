import { seatNames } from '../domain/turn.js';
import { suits, suitNames } from '../domain/suits.js';

function make(tag, options = {}, children = []) {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.hidden) node.hidden = true;
  for (const [key, value] of Object.entries(options.dataset ?? {})) node.dataset[key] = value;
  for (const [key, value] of Object.entries(options.attrs ?? {})) node.setAttribute(key, value);
  for (const child of [].concat(children)) {
    if (child) node.append(child);
  }
  return node;
}

function suitLabel(suit) {
  return suit === null || suit === undefined ? '通用' : suitNames[suit] ?? suit;
}

function renderOwnRow(draftRow, cell) {
  const row = make('div', { className: 'exchange-row', dataset: { role: 'own-row', cellId: cell.id } });
  const offer = make('input', { attrs: { type: 'checkbox', 'data-field': 'offer' } });
  offer.checked = Boolean(draftRow.offer);
  const offerLabel = make('label', { className: 'row-check' }, [offer, '转出']);

  const suit = make('select', { attrs: { 'data-field': 'suit', 'aria-label': `${cell.id} 限定花色` } });
  for (const [value, label] of [['any', '通用格'], ...suits.map(id => [id, `${suitNames[id]}花限定`])]) {
    const option = make('option', { text: label, attrs: { value } });
    if ((draftRow.suit ?? 'any') === value) option.selected = true;
    suit.append(option);
  }

  const price = make('input', {
    attrs: { type: 'number', step: '1', 'data-field': 'price', 'aria-label': `${cell.id} 报价` },
  });
  price.value = String(draftRow.price ?? 2);

  const target = make('select', { attrs: { 'data-field': 'toSeat', 'aria-label': `${cell.id} 可接受对席` } });
  for (const seat of [1, 2]) {
    const option = make('option', { text: seatNames[seat], attrs: { value: String(seat) } });
    if (Number(draftRow.toSeat) === seat) option.selected = true;
    target.append(option);
  }

  row.append(
    make('div', { className: 'cell-title', text: `${cell.id} · ${suitLabel(cell.suit)}格` }),
    offerLabel,
    make('label', { className: 'field', text: '格条件 ', ...{} }, [suit]),
    make('label', { className: 'field', text: '整数报价 ', ...{} }, [price]),
    make('label', { className: 'field', text: '可接对席 ', ...{} }, [target]),
  );
  return row;
}

function renderIncomingRow(draftRow, cell) {
  const row = make('div', { className: 'exchange-row', dataset: { role: 'incoming-row', cellId: cell.id } });
  const request = make('input', { attrs: { type: 'checkbox', 'data-field': 'request' } });
  request.checked = Boolean(draftRow.request);
  const requestLabel = make('label', { className: 'row-check' }, [request, '接取']);
  const from = make('input', { attrs: { type: 'hidden', 'data-field': 'fromSeat' } });
  from.value = String(draftRow.fromSeat ?? cell.initialOwner);
  const price = make('input', {
    attrs: { type: 'number', step: '1', 'data-field': 'price', 'aria-label': `${cell.id} 接取报价` },
  });
  price.value = String(draftRow.price ?? 2);

  row.append(
    make('div', { className: 'cell-title', text: `${cell.id} · ${seatNames[cell.initialOwner]}持有 · ${suitLabel(cell.suit)}格` }),
    requestLabel,
    make('span', { className: 'field static-field', text: `对席 ${seatNames[cell.initialOwner]}` }),
    make('label', { className: 'field', text: '一致报价 ', ...{} }, [price]),
    from,
  );
  return row;
}

export function renderExchangeResult(container, result) {
  container.replaceChildren();
  if (!result) return;

  container.append(make('p', {
    className: 'exchange-objective',
    text: `认可成交 ${result.objective.tradedCells} 格；成交报价总和 ${result.objective.priceSum}。`,
  }));

  if (result.transfers.length === 0) {
    container.append(make('p', { className: 'exchange-empty', text: '没有同时满足同格、双方席位与报价一致及持格上限的转签；可修改报价后重新密封。' }));
  } else {
    const table = make('table', { className: 'exchange-table' });
    const head = make('thead');
    const headRow = make('tr');
    for (const label of ['履约格', '格条件', '出让方', '接收方', '一致报价', '双方报价编号']) {
      headRow.append(make('th', { text: label }));
    }
    head.append(headRow);
    const body = make('tbody');
    for (const transfer of result.transfers) {
      const cell = result.cells.find(item => item.id === transfer.cellId);
      const row = make('tr');
      row.append(
        make('td', { text: transfer.cellId }),
        make('td', { text: suitLabel(cell?.suit ?? null) }),
        make('td', { text: seatNames[transfer.fromSeat] }),
        make('td', { text: seatNames[transfer.toSeat] }),
        make('td', { className: 'price-cell', text: String(transfer.price) }),
        make('td', { className: 'quote-ids', text: `${transfer.sellerQuoteId} / ${transfer.buyerQuoteId}` }),
      );
      body.append(row);
    }
    table.append(head, body);
    container.append(table);
  }

  const holdings = make('ul', { className: 'holdings' });
  result.ownership.forEach((count, seat) => {
    const ids = result.cells.filter(cell => cell.owner === seat).map(cell => cell.id);
    holdings.append(make('li', { text: `${seatNames[seat]}：${count} 格（${ids.join('、') || '无'}）` }));
  });
  container.append(make('h3', { text: '转签生效后的持格' }), holdings);

  const details = make('details', { className: 'candidate-details' });
  details.append(make('summary', { text: `全部有效配对与取舍（${result.candidates.length}）` }));
  const list = make('ol');
  for (const candidate of result.candidates) {
    list.append(make('li', {
      className: candidate.selected ? 'candidate-selected' : 'candidate-unselected',
      text: `${candidate.cellId}：${seatNames[candidate.fromSeat]} → ${seatNames[candidate.toSeat]}，报价 ${candidate.price}，${candidate.selected ? '已计入最优组合' : '未保留'}（${candidate.sellerQuoteId} / ${candidate.buyerQuoteId}）`,
    }));
  }
  details.append(list);
  container.append(details);
}

export function renderExchangePanel(ui, round) {
  const panel = ui.exchangePanel;
  if (!panel) return;
  if (!round?.exchange || round.phase === 'first') {
    panel.hidden = true;
    return;
  }

  panel.hidden = false;
  const scores = round.firstHalfScores ?? [];
  ui.halfSummary.textContent = `第三墩已经结清，上半场成绩锁定：${scores.map((score, seat) => `${seatNames[seat]} ${score}`).join('；')}。现在密封交换下半场履约格。`;

  const isDraft = round.phase === 'exchange';
  ui.exchangeSetup.hidden = !isDraft;
  ui.reviseExchange.hidden = round.phase !== 'exchange-result';
  ui.enterSecond.hidden = round.phase !== 'exchange-result';

  if (isDraft) {
    const { cells, draft } = round.exchange;
    ui.ownCellRows.replaceChildren(...draft.own.map(row => renderOwnRow(row, cells.find(cell => cell.id === row.cellId))));
    ui.incomingCellRows.replaceChildren(...draft.incoming.map(row => renderIncomingRow(row, cells.find(cell => cell.id === row.cellId))));
    ui.exchangeResult.replaceChildren();
  } else {
    renderExchangeResult(ui.exchangeResult, round.exchange.result);
  }
}
