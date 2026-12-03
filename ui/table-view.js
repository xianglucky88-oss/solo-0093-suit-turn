import { seatNames } from '../domain/turn.js';
import { suitNames } from '../domain/suits.js';
import { cardLabel } from './card-label.js';
export function showTable(ui, view) {
  ui.trump.textContent=`${suitNames[view.trump]}为主`;
  ui.turn.textContent=view.scores ? '本局已结约' : `第 ${view.history.length+1} 墩 · 轮到${seatNames[view.seat]}`;
  ui.table.replaceChildren(...seatNames.map((name,seat) => {
    const item=document.createElement('div');
    const play=view.trick.find(p => p.seat===seat);
    item.textContent=`${name} · ${play ? cardLabel(play.card) : `余 ${view.sizes[seat]} 张`}`;
    if (play) item.dataset.suit=play.card.suit;
    return item;
  }));
}
