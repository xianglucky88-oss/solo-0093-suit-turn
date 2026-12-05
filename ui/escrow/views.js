import { suitNames } from '../../domain/suits.js';
import { cardLabel } from '../card-label.js';
import { rankScores } from '../../domain/ranking.js';
import { escrowSeatNames } from '../../domain/escrow/table.js';

const statusText = { open: '待领回', claimed: '已领回', void: '封盘作废' };

export function showEscrowTable(root, view) {
  root.querySelector('[data-escrow-trump]').textContent =
    `${suitNames[view.openingTrump]}开局主 · 当前 ${suitNames[view.trump]}主`;
  root.querySelector('[data-escrow-turn]').textContent = view.finished
    ? '六墩已结约'
    : `第 ${view.nextTrick} 墩 · ${escrowSeatNames[view.lead]} 首攻，轮到 ${escrowSeatNames[view.seat]}`;
  const table = root.querySelector('[data-escrow-table]');
  table.replaceChildren(...escrowSeatNames.map((name, seat) => {
    const item = document.createElement('div');
    const play = view.trick.find(p => p.seat === seat);
    item.textContent = play ? `${name} · ${cardLabel(play.card)}` : `${name} · 余 ${view.hands[seat].length} 张`;
    if (play) item.dataset.suit = play.card.suit;
    return item;
  }));
}

export function showEscrowLedger(root, view) {
  const list = root.querySelector('[data-escrow-history]');
  list.replaceChildren(...view.history.map(entry => {
    const row = document.createElement('li');
    const body = entry.cards.map(play =>
      `${escrowSeatNames[play.seat]} ${cardLabel(play.card)}`).join(' / ');
    const ending = entry.kind === 'escrow'
      ? '寄存墩 · 无赢家，首攻与主色保留'
      : `普通墩 · ${escrowSeatNames[entry.cards.reduce((best, play) => {
        const powerOf = p => (p.card.suit === entry.trump ? 12 + p.card.rank
          : p.card.suit === entry.cards[0].card.suit ? 6 + p.card.rank : p.card.rank);
        return powerOf(play) > powerOf(best) ? play : best;
      }).seat]} 赢，下墩换主`;
    row.textContent = `第${entry.trick}墩 · ${suitNames[entry.trump]}主 · ${body} → ${ending}`;
    return row;
  }));

  const escrowList = root.querySelector('[data-escrow-claims]');
  const claimOf = id => view.claims.find(claim => claim.escrowId === id);
  escrowList.replaceChildren(...view.escrows.map(escrow => {
    const row = document.createElement('li');
    const claim = claimOf(escrow.id);
    const half = view.escrowHalf(escrow.sourceTrick) === 0 ? '上半' : '下半';
    const tail = claim
      ? `由第${claim.trick}墩 ${escrowSeatNames[claim.seat]} 领回（计入${half}）`
      : statusText[escrow.status];
    row.textContent = `${escrow.id} · 第${escrow.sourceTrick}墩 · ${suitNames[escrow.suit]}色寄存 · 花费 ${escrow.cost} · ${suitNames[escrow.suit]}色截止第${escrow.deadline}墩 · ${tail}`;
    return row;
  }));

  const wins = root.querySelector('[data-escrow-wins]');
  wins.replaceChildren(...escrowSeatNames.map((name, seat) => {
    const item = document.createElement('li');
    item.textContent = `${name} 席 · 承诺 ${view.contracts[seat].join(' / ')} · 实得 ${view.wins[seat].join(' / ')} · 分段 ${view.halfScores[seat].join(' / ')}`;
    return item;
  }));
}

export function showEscrowFinish(root, view) {
  const box = root.querySelector('[data-escrow-scores]');
  if (!view.finished) {
    box.replaceChildren();
    return;
  }
  box.replaceChildren(...rankScores(view.scores).map(({ seat, rank, score }) => {
    const item = document.createElement('li');
    item.textContent = `第 ${rank} 名 · ${escrowSeatNames[seat]} 席 · ${score} 分 · 承诺 ${view.contracts[seat].join(' / ')} · 实得 ${view.wins[seat].join(' / ')}`;
    return item;
  }));
}
