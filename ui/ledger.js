import { seatNames } from '../domain/turn.js';
import { suitNames } from '../domain/suits.js';
import { cardLabel } from './card-label.js';
export function showLedger(ui,view) {
  ui.wins.textContent=`你的承诺 ${view.ownGoals.join(' / ')} · 实得 ${view.wins[0].join(' / ')}`;
  ui.history.replaceChildren(...view.history.map(trick => {
    const row=document.createElement('li');
    row.textContent=`${suitNames[trick.trump]}主 · ${trick.cards.map(play=>`${seatNames[play.seat]} ${cardLabel(play.card)}`).join(' / ')} → ${seatNames[trick.winner]}赢，下墩${suitNames[trick.nextTrump]}主`;
    return row;
  }));
}
