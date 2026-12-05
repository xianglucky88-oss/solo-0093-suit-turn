import { seatNames } from '../domain/turn.js';
import { suitNames } from '../domain/suits.js';
import { cardLabel } from './card-label.js';
export function showTable(ui, view) {
  ui.trump.textContent=`${suitNames[view.trump]}为主`;
  if (view.scores) {
    ui.turn.textContent='本局已结约';
  } else if (view.merge) {
    const received=view.merge.columns[0].length;
    ui.turn.textContent=`并墩第 3、4 墩 · 已收 ${received}/3 席 · 轮到${seatNames[view.seat]}`;
  } else {
    ui.turn.textContent=`第 ${view.history.length+1} 墩 · 轮到${seatNames[view.seat]}`;
  }
  ui.table.replaceChildren(...seatNames.map((name,seat) => {
    const item=document.createElement('div');
    const play=view.trick.find(p => p.seat===seat);
    item.textContent=`${name} · ${play ? cardLabel(play.card) : `余 ${view.sizes[seat]} 张`}`;
    if (play) item.dataset.suit=play.card.suit;
    return item;
  }));
}
