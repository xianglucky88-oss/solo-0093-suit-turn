import { handCards } from '../../domain/hands.js';
import { cardLabel } from '../card-label.js';
import { escrowSeatNames } from '../../domain/escrow/table.js';

// 寄墩赛三席起手牌全部公开：按当前轮到席位高亮合法牌，点牌即出。
export function showEscrowHands(root, view, review, onPlay) {
  const container = root.querySelector('[data-escrow-hands]');
  container.replaceChildren(...escrowSeatNames.map((name, seat) => {
    const block = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = `${name} 席${view && seat === view.seat && !view.finished && !review ? '（出牌）' : ''}`;
    block.append(title);
    const row = document.createElement('div');
    row.className = 'hand-row';
    const hand = review ? review.frames[review.index].hands[seat] : view.hands[seat];
    const legalIds = (!review && view && seat === view.seat && !view.finished)
      ? legalIdsFor(view, seat) : [];
    row.append(...handCards(hand).map(card => {
      const button = document.createElement('button');
      button.className = 'card';
      button.dataset.suit = card.suit;
      button.textContent = cardLabel(card);
      button.disabled = !legalIds.includes(card.id);
      button.onclick = () => onPlay(seat, card.id);
      return button;
    }));
    block.append(row);
    return block;
  }));
}

function legalIdsFor(view, seat) {
  const leadSuit = view.trick[0]?.card.suit;
  if (leadSuit === undefined) return view.hands[seat];
  const follow = view.hands[seat].filter(id => id.startsWith(`${leadSuit}-`));
  return follow.length ? follow : view.hands[seat];
}
