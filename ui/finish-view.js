import { rankScores } from '../domain/ranking.js';
import { seatNames } from '../domain/turn.js';
export function showFinish(ui, view) {
  ui.scores.replaceChildren(...(view.scores ? rankScores(view.scores) : []).map(({ score, seat, rank }) => {
    const item = document.createElement('li');
    item.textContent = `第 ${rank} 名 · ${seatNames[seat]} · ${score} 分 · 承诺 ${view.revealedGoals[seat].join(' / ')} · 实得 ${view.wins[seat].join(' / ')}`;
    return item;
  }));
}
