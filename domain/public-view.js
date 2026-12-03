export function publicView(table) {
  const { history, trick, wins, trump, seat, contracts, scores } = table;
  return { history, trick, wins, trump, seat, ownCards:table.hands[0], sizes:table.hands.map(hand => hand.length),
    ownGoals:contracts[0], revealedGoals:scores ? contracts : null, scores };
}
