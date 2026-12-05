import {
  analyzeFourthTrick,
  findPolicyRefutation,
  responseMapForChoice,
  parsePathKey,
} from '../domain/practice.js';
import { cardById } from '../domain/deck.js';
import { cardLabel } from './card-label.js';
import { seatNames } from '../domain/turn.js';
import { suitNames } from '../domain/suits.js';

let session = null;

export function resetPractice() {
  session = null;
}

function isFourthLeadFrame(frame) {
  return Boolean(frame && frame.history?.length === 3 && frame.trick?.length === 0
    && frame.seat === 0 && !frame.scores);
}

function cardText(cardId) {
  const card = cardById.get(cardId);
  return card ? cardLabel(card) : cardId;
}

function createElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function statusCopy(opening, report) {
  const count = report.compatibleDealCount;
  if (opening.status === 'public-guaranteed') {
    return {
      badge: '公开可保',
      text: `存在一套只凭本席手牌与公开出牌的统一应对；对全部 ${count} 份相容分牌和所有合法对手打法，后半都恰好赢 ${report.target} 墩（多赢也算失约）。`,
    };
  }
  if (opening.status === 'perfect-only') {
    return {
      badge: '看清暗牌才可保',
      text: `逐份事先看清这 ${count} 份相容暗牌时，每份都有保约打法；但公开条件下找不到一套覆盖所有分牌的共同应对。`,
    };
  }
  return {
    badge: '存在死局分牌',
    text: `${opening.perfectImpossibleDealIds.length} / ${count} 份相容分牌即使事先看清全部暗牌，也不存在能对所有合法对手打法恰好保 ${report.target} 墩的办法。`,
  };
}

function describePath(path) {
  if (!path.length) return '当前公开局面';
  return parsePathKey(path.map(play => `${play.seat}:${play.cardId}`).join('>'))
    .map(play => `${seatNames[play.seat]} ${cardText(play.cardId)}`)
    .join(' → ');
}

function renderCounterexample(container, counterexample, report) {
  container.replaceChildren();
  if (!counterexample) {
    container.append(createElement('p', 'practice-verdict ok',
      '未找到拆穿过程：所选应对覆盖全部相容分牌与合法对手打法，能保住确切墩数。'));
    return;
  }

  if (counterexample.kind !== 'line') {
    container.append(createElement('p', 'practice-verdict bad',
      `所选应对在节点 ${counterexample.key ?? ''} 无法执行：${counterexample.kind === 'illegal-policy' ? '选择了当时不合法的牌' : '缺少该公开节点的应对'}。`));
    return;
  }

  const verdict = createElement('div', `practice-verdict bad ${counterexample.outcome}`);
  verdict.append(createElement('strong', null,
    `拆穿成功：后半实赢 ${counterexample.playerWins} / 目标 ${counterexample.target} 墩，${counterexample.outcome === 'overshoot' ? '超过目标' : '未达目标'}。`));
  container.append(verdict);

  const deal = createElement('div', 'counterexample-deal');
  deal.append(createElement('p', null, `真实可行的相容分牌证据：${counterexample.dealId}（推演枚举之一，不是读取到的实际暗牌）`));
  const hands = createElement('ul', 'deal-hands');
  for (const seat of [1, 2]) {
    const item = createElement('li');
    item.append(createElement('strong', null, `${seatNames[seat]}：`));
    item.append(document.createTextNode(counterexample.assignment[seat].map(cardText).join('、')));
    hands.append(item);
  }
  deal.append(hands);
  container.append(deal);

  const tricks = createElement('ol', 'counterexample-tricks');
  counterexample.continuationTricks.forEach((trick, index) => {
    const row = createElement('li', 'counterexample-trick');
    const plays = createElement('span', 'counterexample-plays');
    trick.cards.forEach(play => {
      const chip = createElement('span', `play-chip seat-${play.seat}${play.seat === 0 ? ' player-play' : ''}`,
        `${seatNames[play.seat]} ${cardLabel(play.card)}`);
      plays.append(chip);
    });
    const result = createElement('span', 'counterexample-result',
      `第 ${4 + index} 墩 → ${seatNames[trick.winner]}赢，下一墩${suitNames[trick.nextTrump]}主`);
    row.append(plays, result);
    tricks.append(row);
  });
  container.append(tricks);
  container.append(createElement('p', 'practice-note',
    '这条过程中的每张牌都属于该相容分牌并满足跟色与换主规则；它只用于复盘所选应对，不会改变实际手牌、契约或本局得分。'));
}

function renderSelectedEditor(ui, opening, report) {
  const editor = createElement('section', 'policy-editor');
  editor.append(createElement('h3', null, `选择具体应对并查找拆穿：${cardText(opening.leadId)}`));

  const controls = createElement('div', 'policy-controls');
  const label = createElement('label');
  label.htmlFor = 'practice-policy-choice';
  label.textContent = '具体应对';
  const select = document.createElement('select');
  select.id = 'practice-policy-choice';

  if (opening.strategy) {
    const option = document.createElement('option');
    option.value = 'solver';
    option.textContent = `求解器统一公开应对（${opening.status === 'public-guaranteed' ? '可稳保' : '仅该树内方案'}）`;
    select.append(option);
  }
  for (const cardId of report.ownHand.filter(id => id !== opening.leadId)) {
    const option = document.createElement('option');
    option.value = `fixed:${cardId}`;
    option.textContent = `固定后续：下一个两牌决策优先出 ${cardText(cardId)}`;
    select.append(option);
  }
  select.value = session.policyChoice;
  select.addEventListener('change', () => {
    session.policyChoice = select.value;
    session.counterexample = null;
    renderSession(ui);
  });
  label.append(select);

  const checkButton = createElement('button', 'practice-check', '查找能拆穿此应对的真实过程');
  checkButton.type = 'button';
  checkButton.addEventListener('click', () => {
    try {
      const responses = responseMapForChoice(opening, session.policyChoice);
      session.counterexample = findPolicyRefutation(report, opening.leadId, responses);
      renderSession(ui);
      requestAnimationFrame(() => document.getElementById('practice-counterexample')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    } catch (error) {
      ui.error.textContent = error.message;
    }
  });
  controls.append(label, checkButton);
  editor.append(controls);

  if (opening.strategy) {
    const details = document.createElement('details');
    details.className = 'strategy-details';
    details.append(createElement('summary', null, '查看求解器统一应对的公开节点明细'));
    const nodeById = new Map(opening.decisionNodes.map(node => [node.key, node]));
    const choices = Object.entries(opening.strategy.responses)
      .filter(([key]) => nodeById.get(key)?.legalCardIds.length > 1);
    const list = createElement('ul', 'strategy-node-list');
    if (choices.length === 0) {
      list.append(createElement('li', null, '后续只剩强制合法牌，没有额外选择。'));
    }
    for (const [key, cardId] of choices) {
      const node = nodeById.get(key);
      const item = createElement('li');
      item.append(createElement('span', 'node-situation', `${describePath(node?.path ?? parsePathKey(key))}：`));
      item.append(createElement('strong', null, `本席出 ${cardText(cardId)}`));
      list.append(item);
    }
    details.append(list);
    editor.append(details);
  }

  const resultBox = createElement('div', 'counterexample-box');
  resultBox.id = 'practice-counterexample';
  renderCounterexample(resultBox, session.counterexample, report);
  editor.append(resultBox);
  return editor;
}

function renderSession(ui) {
  const report = session.report;
  ui.practiceBody.replaceChildren();

  const summary = createElement('div', 'practice-summary');
  summary.append(createElement('span', 'practice-chip', `后半目标：恰好 ${report.target} 墩`));
  summary.append(createElement('span', 'practice-chip', `当前主色：${suitNames[report.trump]}`));
  summary.append(createElement('span', 'practice-chip', `相容分牌：${report.compatibleDealCount} 份`));
  summary.append(createElement('p', 'practice-note',
    '推演只使用本席三张剩牌、前三墩公开出牌和当前牌桌；不接收牌种种子或对手真实暗牌。相同公开到达只能使用同一应对。'));
  ui.practiceBody.append(summary);

  const list = createElement('div', 'opening-list');
  for (const opening of report.openings) {
    const info = statusCopy(opening, report);
    const row = createElement('article', `opening-card status-${opening.status}${opening.leadId === session.selectedLeadId ? ' selected' : ''}`);
    const head = createElement('div', 'opening-head');
    head.append(createElement('strong', 'opening-lead', `起手 ${cardText(opening.leadId)}`));
    head.append(createElement('span', `status-badge ${opening.status}`, info.badge));
    row.append(head, createElement('p', 'opening-copy', info.text));

    const choose = createElement('button', 'choose-policy',
      opening.leadId === session.selectedLeadId ? '正在下方复盘此起手' : '选择此起手做应对复盘');
    choose.type = 'button';
    choose.addEventListener('click', () => {
      session.selectedLeadId = opening.leadId;
      session.policyChoice = opening.strategy ? 'solver'
        : `fixed:${report.ownHand.find(id => id !== opening.leadId)}`;
      session.counterexample = null;
      renderSession(ui);
    });
    row.append(choose);
    list.append(row);
  }
  ui.practiceBody.append(list);

  const selected = report.openings.find(opening => opening.leadId === session.selectedLeadId) ?? report.openings[0];
  session.selectedLeadId = selected.leadId;
  ui.practiceBody.append(renderSelectedEditor(ui, selected, report));
}

function createSession(report) {
  const first = report.openings[0];
  return {
    report,
    selectedLeadId: first.leadId,
    policyChoice: first.strategy ? 'solver' : `fixed:${report.ownHand.find(id => id !== first.leadId)}`,
    counterexample: null,
  };
}

export function openPracticeInput(ui, input) {
  const report = analyzeFourthTrick(input);
  session = createSession(report);
  renderPractice(ui, { frame: null, target: report.target });
}

export function renderPractice(ui, context) {
  if (!ui.practiceAnalyze || !ui.practiceBody) return;
  const frame = context?.frame ?? null;
  const eligible = isFourthLeadFrame(frame);
  ui.practiceAnalyze.disabled = !eligible;

  if (session) {
    ui.practiceHint.textContent = `当前显示第4墩起手前的只读推演快照（目标恰好 ${session.report.target} 墩）。实际牌局继续或回顾移动都不会改写这份练习，也不会改变本局得分。`;
    renderSession(ui);
    return;
  }

  ui.practiceBody.replaceChildren();
  if (eligible) {
    ui.practiceHint.textContent = `已停在前三墩完成、轮到你领出第四墩的公开局面；你填写的后半目标是 ${context.target} 墩。点击按钮比较三个合法起手。`;
  } else {
    ui.practiceHint.textContent = '在实战或逐墩回顾中，把画面停在前三墩刚完成、牌桌为空且轮到你领出第四墩的那一帧，即可启用推演。';
  }
}

export function bindPractice(ui, getContext) {
  ui.practiceAnalyze.addEventListener('click', () => {
    const context = getContext();
    try {
      const frame = context.frame;
      const target = Number(context.target);
      const report = analyzeFourthTrick({
        ownHand: frame.hands[0],
        history: frame.history,
        trump: frame.trump,
        target,
      });
      session = createSession(report);
      renderPractice(ui, context);
    } catch (error) {
      ui.error.textContent = error.message;
    }
  });
}
