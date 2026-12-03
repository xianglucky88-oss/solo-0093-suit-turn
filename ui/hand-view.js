import { handCards } from '../domain/hands.js';
import { cardLabel } from './card-label.js';
export function showHand(container, hand, legal, onPlay) {
  const cards = handCards(hand).sort((a,b) => a.suit.localeCompare(b.suit) || a.rank - b.rank);
  container.replaceChildren(...cards.map(card => {
    const button=document.createElement('button');
    button.className='card';
    button.dataset.suit=card.suit;
    button.textContent=cardLabel(card);
    button.disabled=!legal.includes(card.id);
    button.onclick=() => onPlay(card.id);
    return button;
  }));
}
