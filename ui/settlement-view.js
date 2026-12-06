import { seatNames } from '../domain/turn.js';
import { suitNames } from '../domain/suits.js';
import { cardLabel } from './card-label.js';

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function redemptionText(redemption) {
  const condition = redemption.kind === 'any'
    ? '通用格'
    : `${suitNames[redemption.cellSuit]}花限定格`;
  const card = redemption.card ? cardLabel(redemption.card) : redemption.cardId ?? '未知牌';
  return `第 ${redemption.trickNumber} 墩 · ${suitNames[redemption.winningSuit] ?? redemption.winningSuit}花实际赢牌 ${card} → 兑现 ${redemption.cellId}（${condition}）`;
}

export function renderSettlement(container, settlement) {
  if (!container) return;
  container.replaceChildren();
  if (!settlement?.cellSettlement) {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  const { cellSettlement, firstHalfScores = null } = settlement;
  const grid = make('div', 'settlement-grid');

  for (const seatResult of cellSettlement.seats) {
    const card = make('article', 'settlement-card');
    card.append(make('h3', '', seatNames[seatResult.seat]));
    const lines = [
      `下半场实际赢墩：${seatResult.actualWins}`,
      `持有格：${seatResult.cellCount}；成功兑现：${seatResult.redeemedCount}`,
      `未兑现格：${seatResult.unredeemedCells}（每格 -2）`,
      `无法配到格的赢墩：${seatResult.unmatchedWins}（每墩 -2）`,
      `全兑且格数恰好奖励：${seatResult.bonus ? `+${seatResult.bonus}` : '0'}`,
      `下半场得分：${seatResult.score}`,
    ];
    const list = make('ul', 'settlement-lines');
    for (const line of lines) list.append(make('li', '', line));
    card.append(list);

    const redemptionList = make('ol', 'redemption-list');
    if (seatResult.redemptions.length) {
      for (const redemption of seatResult.redemptions) {
        redemptionList.append(make('li', '', redemptionText(redemption)));
      }
    } else {
      redemptionList.append(make('li', 'muted', '没有兑现任何格'));
    }
    card.append(make('h4', '', '逐墩兑现核对'), redemptionList);

    if (seatResult.unredeemedCellIds.length || seatResult.unmatchedTrickNumbers.length) {
      const gaps = make('p', 'settlement-gaps');
      gaps.textContent = [
        seatResult.unredeemedCellIds.length ? `未兑现格：${seatResult.unredeemedCellIds.join('、')}` : '',
        seatResult.unmatchedTrickNumbers.length ? `无格赢墩：第 ${seatResult.unmatchedTrickNumbers.join('、')} 墩` : '',
      ].filter(Boolean).join('；');
      card.append(gaps);
    }
    grid.append(card);
  }
  container.append(grid);

  if (firstHalfScores) {
    const totals = make('table', 'score-audit-table');
    const head = make('thead');
    const headRow = make('tr');
    for (const label of ['席位', '上半场锁定分', '下半场格约分', '总分']) {
      headRow.append(make('th', '', label));
    }
    head.append(headRow);
    const body = make('tbody');
    cellSettlement.seats.forEach((seatResult, seat) => {
      const row = make('tr');
      row.append(
        make('td', '', seatNames[seat]),
        make('td', '', String(firstHalfScores[seat])),
        make('td', '', String(seatResult.score)),
        make('td', 'total-score', String(firstHalfScores[seat] + seatResult.score)),
      );
      body.append(row);
    });
    totals.append(head, body);
    container.append(totals);
  }
}
