import { seatNames } from '../domain/turn.js';
import { suitNames } from '../domain/suits.js';
import { cardLabel } from './card-label.js';
import { legalMergePairs } from '../domain/merge.js';

function createCardChip(play) {
  const chip = document.createElement('span');
  chip.className = 'merge-card';
  chip.dataset.suit = play.card.suit;
  chip.textContent = `${seatNames[play.seat]} ${cardLabel(play.card)}`;
  return chip;
}

export function showMerge(container, frame, { interactive = false, onPair = null } = {}) {
  const merge = frame.merge;
  if (!merge) {
    container.hidden = true;
    container.replaceChildren();
    return;
  }

  container.hidden = false;
  container.replaceChildren();

  const heading = document.createElement('h3');
  heading.className = 'merge-heading';
  const received = merge.columns[0].length;
  heading.textContent = `并墩 · 第三、四墩同收 · 共用${suitNames[frame.trump]}主 · 已收 ${received}/3 席`;
  container.append(heading);

  const columns = document.createElement('div');
  columns.className = 'merge-columns';
  merge.columns.forEach((plays, columnIndex) => {
    const column = document.createElement('section');
    column.className = 'merge-column';
    const title = document.createElement('h4');
    const trickNumber = columnIndex === 0 ? 3 : 4;
    const lead = plays[0]?.card;
    title.textContent = `第 ${trickNumber} 墩 · 首门 ${lead ? suitNames[lead.suit] : '待摆'}`;
    column.append(title);

    const cards = document.createElement('div');
    cards.className = 'merge-column-cards';
    for (let slot = 0; slot < 3; slot += 1) {
      const play = plays[slot];
      if (play) cards.append(createCardChip(play));
      else {
        const empty = document.createElement('span');
        empty.className = 'merge-slot';
        empty.textContent = '待出牌';
        cards.append(empty);
      }
    }
    column.append(cards);
    columns.append(column);
  });
  container.append(columns);

  const actor = frame.seat;
  const options = legalMergePairs(frame.hands[actor], merge);
  const pairPanel = document.createElement('section');
  pairPanel.className = 'merge-pairs';
  const pairTitle = document.createElement('h4');
  const canSubmit = interactive && actor === 0 && !frame.scores;
  pairTitle.textContent = canSubmit
    ? '选择一组有序配对：第一张入第三墩，第二张入第四墩'
    : `${seatNames[actor]} 当前可用的合法配对（录像复核）`;
  pairPanel.append(pairTitle);

  const pairList = document.createElement('div');
  pairList.className = 'pair-list';
  for (const option of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pair-option';
    button.dataset.followed = String(option.followedColumns);
    const [third, fourth] = option.cards;
    const followText = merge.columns[0].length
      ? ` · 可跟中 ${option.followedColumns}/2 列`
      : ` · 首门 ${suitNames[third.suit]} / ${suitNames[fourth.suit]}`;
    button.textContent = `第三墩 ${cardLabel(third)} → 第四墩 ${cardLabel(fourth)}${followText}`;
    button.disabled = !canSubmit;
    button.onclick = () => {
      if (canSubmit && onPair) onPair([...option.ids]);
    };
    pairList.append(button);
  }
  pairPanel.append(pairList);
  container.append(pairPanel);
}
