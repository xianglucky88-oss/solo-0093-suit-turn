// 封盘归责与线下赛评分。
// 已成立申诉：从被诉墩至该半局结束，被诉席的实赢墩从其履约数中扣除。
// 同一实赢墩只能扣一次且无人接收；晚到下半局的证牌仍追回上半局（按被诉墩所在半处理）。
// 原评分使用归责后的前后半履约墩：每半基础 1 分，归责后每赢一墩再得 1 分。

export function applyDeductions(match) {
  const actualWins = actualWinCounts(match);
  const deductions = [];
  const deductedTricks = new Set();
  const attributedWins = [[0, 0], [0, 0], [0, 0]];

  for (const appeal of match.appeals) {
    const evidence = match.matching.assignments[appeal.id];
    if (!evidence) continue;
    const half = match.tricks[appeal.trickIndex].half;
    for (const trick of match.tricks) {
      if (trick.half !== half || trick.index < appeal.trickIndex) continue;
      if (trick.winnerSeat !== appeal.respondent) continue;
      const key = `${appeal.respondent}:${trick.index}`;
      if (deductedTricks.has(key)) continue;
      deductedTricks.add(key);
      deductions.push({
        appealId: appeal.id,
        seat: appeal.respondent,
        trickIndex: trick.index,
        half,
        card: evidence.card,
        revealedAt: evidence.revealedAt,
      });
    }
  }

  for (let seat = 0; seat < 3; seat += 1) {
    for (let half = 0; half < 2; half += 1) {
      const removed = deductions
        .filter(item => item.seat === seat && item.half === half).length;
      attributedWins[seat][half] = actualWins[seat][half] - removed;
    }
  }

  const scores = attributedWins.map((wins, seat) => scoreSeat(wins));
  const pledgeResults = attributedWins.map((wins, seat) =>
    wins.map((count, half) => count >= match.pledges[seat][half]));
  return { ...match, actualWins, deductions, attributedWins, scores, pledgeResults };
}

function actualWinCounts(match) {
  const wins = [[0, 0], [0, 0], [0, 0]];
  for (const trick of match.tricks) {
    wins[trick.winnerSeat][trick.half] += 1;
  }
  return wins;
}

// 线下赛评分：每半基础 1 分，归责后该半每赢一墩再得 1 分。
function scoreSeat(wins) {
  return 2 + wins[0] + wins[1];
}
