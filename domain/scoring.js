export function scoreContracts(contracts,wins) {
  return contracts.map((goals,seat) => goals.map((goal,half) => {
    const actual = wins[seat][half];
    return actual + (actual === goal ? 4 : -2 * Math.abs(actual - goal));
  }).reduce((a,b) => a+b,0));
}
