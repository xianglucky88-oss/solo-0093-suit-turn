export function addWin(wins, seat, half) {
  return wins.map((count,i) => i === seat ? count.map((n,j) => n + Number(j === half)) : count);
}
