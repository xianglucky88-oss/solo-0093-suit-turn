export function publicView(table) {
  const { history, trick, wins, trump, seat, contracts, scores, merge, variant } = table;
  return { history, trick, wins, trump, seat, merge, variant, ownCards:table.hands[0], sizes:table.hands.map(hand => hand.length),
    ownGoals:contracts[0], revealedGoals:scores ? contracts : null, scores };
}
