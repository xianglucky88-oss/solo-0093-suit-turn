export function cardPower(card, lead, trump) {
  if (card.suit === trump) return 12 + card.rank;
  if (card.suit === lead) return 6 + card.rank;
  return card.rank;
}
export function winningPlay(trick,trump) {
  const lead = trick[0].card.suit;
  return trick.reduce((best,play) => cardPower(play.card,lead,trump) > cardPower(best.card,lead,trump) ? play : best);
}
