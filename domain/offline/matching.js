// 证牌匹配引擎。
// 每个回顾时点只用已经发生的出牌：只有被诉席后来亲自公开打出、且在候选名单中的牌才可采证。
// 一张证牌只能归给一件申诉，一件最多采一张。
// 同一张牌与多件申诉相符时：
//   1) 先让尽可能多的申诉成立；
//   2) 再从早到晚优先使申诉成立（申诉按登记顺序排列）；
//   3) 仍相同时，依申诉顺序偏好更早公开的证牌。
// 新证牌公开后重新匹配，可更换较早申诉所用证牌以支持另案；封盘仍未配上的记不成立。

export function recomputeMatching(match) {
  const appeals = match.appeals;
  const optionsByAppeal = appeals.map(appeal => eligibleEvidence(match, appeal));
  const best = bestAssignment(optionsByAppeal);

  const assignments = {};
  const unassigned = [];
  appeals.forEach((appeal, i) => {
    const option = best[i];
    if (option === null) {
      unassigned.push(appeal.id);
    } else {
      assignments[appeal.id] = optionsByAppeal[i][option];
    }
  });

  return { ...match, matching: { assignments, unassigned } };
}

function eligibleEvidence(match, appeal) {
  const trick = match.tricks[appeal.trickIndex];
  const respondentPlays = new Map(
    match.tricks
      .flatMap(item => item.cards)
      .filter(play => play.seat === appeal.respondent)
      .map(play => [play.card, play.index]),
  );
  return appeal.candidates
    .filter(card => respondentPlays.has(card))
    .map(card => ({ card, revealedAt: respondentPlays.get(card), leadSuit: trick.leadSuit }))
    .sort((a, b) => a.revealedAt - b.revealedAt);
}

// 返回每个申诉选中的选项下标，未配上为 null。
function bestAssignment(optionsByAppeal) {
  const usedCards = new Set();
  const assignment = optionsByAppeal.map(() => null);
  let best = null;

  function visit(i) {
    if (i === optionsByAppeal.length) {
      const candidate = [...assignment];
      if (!best || comparePreference(candidate, best, optionsByAppeal) < 0) {
        best = candidate;
      }
      return;
    }
    const options = optionsByAppeal[i];
    // 先尝试让本件申诉成立：选项已按证牌公开从早到晚排序。
    for (const [optionIndex, option] of options.entries()) {
      if (usedCards.has(option.card)) continue;
      usedCards.add(option.card);
      assignment[i] = optionIndex;
      visit(i + 1);
      assignment[i] = null;
      usedCards.delete(option.card);
    }
    // 再尝试让本件暂不成立，保证可比较最大成立数。
    visit(i + 1);
  }

  visit(0);
  return best ?? optionsByAppeal.map(() => null);
}

// 字典序偏好（越小越好）：
//   1) 成立总数越多（未成立数越少）；
//   2) 按申诉登记顺序，越早的申诉越优先成立；
//   3) 对已成立申诉，按申诉顺序偏好更早公开的证牌。
function comparePreference(left, right, optionsByAppeal) {
  const leftUnsatisfied = left.filter(value => value === null).length;
  const rightUnsatisfied = right.filter(value => value === null).length;
  if (leftUnsatisfied !== rightUnsatisfied) return leftUnsatisfied - rightUnsatisfied;

  for (let i = 0; i < left.length; i += 1) {
    const leftSet = left[i] !== null ? 1 : 0;
    const rightSet = right[i] !== null ? 1 : 0;
    if (leftSet !== rightSet) return rightSet - leftSet;
  }
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] === null || right[i] === null) continue;
    const leftReveal = optionsByAppeal[i][left[i]].revealedAt;
    const rightReveal = optionsByAppeal[i][right[i]].revealedAt;
    if (leftReveal !== rightReveal) return leftReveal - rightReveal;
  }
  return 0;
}
