export function rankScores(scores) {
  return scores.map((score, seat) => ({
    seat, score, rank: 1 + scores.filter(other => other > score).length,
  })).sort((a, b) => a.rank - b.rank || a.seat - b.seat);
}
