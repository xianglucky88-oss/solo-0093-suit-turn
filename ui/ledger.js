import { seatNames } from '../domain/turn.js';
import { suitNames } from '../domain/suits.js';
import { cardLabel } from './card-label.js';
export function showLedger(ui,view) {
  ui.wins.textContent=`你的承诺 ${view.ownGoals.join(' / ')} · 实得 ${view.wins[0].join(' / ')}`;
  ui.history.replaceChildren(...view.history.map(trick => {
    const row=document.createElement('li');
    const plays=trick.cards.map(play=>`${seatNames[play.seat]} ${cardLabel(play.card)}`).join(' / ');
    const winner=`${seatNames[trick.winner]}赢`;
    if (trick.kind==='merge-column') {
      const trickNumber=trick.column===0 ? 3 : 4;
      const half=trick.column===0 ? '上半局' : '下半局';
      const followUp=trick.column===0
        ? `两列并墩，共用${suitNames[trick.trump]}主`
        : `下一墩由${seatNames[trick.winner]}领，${suitNames[trick.nextTrump]}为主`;
      row.textContent=`并墩第 ${trickNumber} 墩（${half}）· ${suitNames[trick.trump]}主 · ${plays} → ${winner} · ${followUp}`;
    } else {
      row.textContent=`${suitNames[trick.trump]}主 · ${plays} → ${winner}，下墩${suitNames[trick.nextTrump]}主`;
    }
    return row;
  }));
}
