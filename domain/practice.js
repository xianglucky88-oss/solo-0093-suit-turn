import { cardById, deck } from './deck.js';
import { legalCards } from './legal-cards.js';
import { nextSeat } from './turn.js';
import { winningPlay } from './winner.js';

const cardOrder = new Map(deck.map((card, index) => [card.id, index]));

export function compareCardIds(a, b) {
  return (cardOrder.get(a) ?? Number.MAX_SAFE_INTEGER) - (cardOrder.get(b) ?? Number.MAX_SAFE_INTEGER)
    || a.localeCompare(b);
}

function isSuit(value) {
  return typeof value === 'string' && ['ember', 'wave', 'leaf'].includes(value);
}

function validatePublicHistory(history) {
  if (!Array.isArray(history) || history.length !== 3) {
    throw new Error('第四墩推演需要已公开且完成的前三墩');
  }
  const seen = new Set();
  let leader = 0;
  let previousNextTrump = null;

  history.forEach((trick, trickIndex) => {
    if (!trick || !Array.isArray(trick.cards) || trick.cards.length !== 3) {
      throw new Error('公开出牌记录中的每一墩须有三张牌');
    }
    if (!isSuit(trick.trump)) throw new Error('公开出牌记录的主色无效');

    trick.cards.forEach((play, playIndex) => {
      const expectedSeat = (leader + playIndex) % 3;
      if (!play || play.seat !== expectedSeat || ![0, 1, 2].includes(play.seat)) {
        throw new Error('公开出牌的座次顺序与赢家换攻不一致');
      }
      const card = play.card;
      if (!card || !cardById.has(card.id) || card.suit !== cardById.get(card.id).suit
        || card.rank !== cardById.get(card.id).rank) {
        throw new Error(`公开出牌包含牌堆中不存在的牌：${card?.id ?? '未知'}`);
      }
      if (seen.has(card.id)) throw new Error('公开出牌中同一张牌出现了两次');
      seen.add(card.id);
    });

    const winner = winningPlay(trick.cards, trick.trump);
    if (trick.winner !== winner.seat) throw new Error('公开记录的墩赢家与真实赢牌规则不一致');
    if (trick.nextTrump !== winner.card.suit) throw new Error('公开记录的换主颜色与赢牌花色不一致');
    if (previousNextTrump !== null && trick.trump !== previousNextTrump) {
      throw new Error('下一墩主色没有沿用上一墩赢牌花色');
    }
    previousNextTrump = trick.nextTrump;
    leader = trick.winner;
  });

  return previousNextTrump;
}

/**
 * Enumerate every opponent split consistent with the player's remaining hand
 * and the three publicly completed tricks. The seed and the real opponent
 * hands are intentionally neither accepted nor read here.
 */
export function enumerateCompatibleDeals(ownHand, history) {
  if (!Array.isArray(ownHand) || ownHand.length !== 3
    || ownHand.some(id => typeof id !== 'string' || !cardById.has(id))) {
    throw new Error('第四墩起手前，本席应恰有三张剩余牌');
  }
  if (new Set(ownHand).size !== 3) throw new Error('本席剩余牌不能重复');

  const lastTrump = validatePublicHistory(history);
  const playedIds = history.flatMap(trick => trick.cards.map(play => play.card.id));
  const knownIds = new Set([...ownHand, ...playedIds]);
  if (knownIds.size !== 12) throw new Error('本席剩牌与前三墩公开牌存在重复或数量不一致');

  const unseen = deck.map(card => card.id).filter(id => !knownIds.has(id));
  if (unseen.length !== 6) throw new Error('剩余未知牌数量不是六张');

  const deals = [];
  let dealNumber = 0;
  for (let i = 0; i < unseen.length; i++) {
    for (let j = i + 1; j < unseen.length; j++) {
      for (let k = j + 1; k < unseen.length; k++) {
        const seatOne = [unseen[i], unseen[j], unseen[k]].sort(compareCardIds);
        const seatTwo = unseen.filter((_, index) => index !== i && index !== j && index !== k)
          .sort(compareCardIds);
        const assignment = { 1: seatOne, 2: seatTwo };
        if (historyIsLegal(ownHand, assignment, history)) {
          dealNumber += 1;
          deals.push({ id: `compatible-${dealNumber}`, hands: assignment });
        }
      }
    }
  }
  return { deals, currentTrump: lastTrump };
}

function historyIsLegal(ownHand, assignment, history) {
  const playedBySeat = { 0: [], 1: [], 2: [] };
  for (const trick of history) {
    for (const play of trick.cards) playedBySeat[play.seat].push(play.card.id);
  }
  const hands = {
    0: [...ownHand, ...playedBySeat[0]].sort(compareCardIds),
    1: [...assignment[1], ...playedBySeat[1]].sort(compareCardIds),
    2: [...assignment[2], ...playedBySeat[2]].sort(compareCardIds),
  };

  for (const trick of history) {
    const currentTrick = [];
    for (const play of trick.cards) {
      const legalIds = legalCards(hands[play.seat], currentTrick).map(card => card.id);
      if (!legalIds.includes(play.card.id)) return false;
      hands[play.seat] = hands[play.seat].filter(id => id !== play.card.id);
      currentTrick.push(play);
    }
  }
  return true;
}

export function pathKey(path) {
  return path.map(play => `${play.seat}:${play.cardId}`).join('>');
}

export function parsePathKey(key) {
  if (typeof key !== 'string') throw new Error('应对节点键无效');
  return key.split('>').map(part => {
    const separator = part.indexOf(':');
    const seat = Number(part.slice(0, separator));
    const cardId = part.slice(separator + 1);
    if (![0, 1, 2].includes(seat) || !cardById.has(cardId)) throw new Error('应对节点键包含非法出牌');
    return { seat, cardId };
  });
}

function createWorld(analysis, deal) {
  return {
    dealId: deal.id,
    assignment: { 1: [...deal.hands[1]], 2: [...deal.hands[2]] },
    hands: {
      0: [...analysis.ownHand],
      1: [...deal.hands[1]],
      2: [...deal.hands[2]],
    },
    trick: [],
    trump: analysis.trump,
    seat: 0,
    completed: 0,
    wins: [0, 0, 0],
    path: [],
    segmentHistory: [],
  };
}

function applyMove(state, cardId) {
  const card = cardById.get(cardId);
  if (!card) throw new Error(`未知牌：${cardId}`);
  const legal = legalCards(state.hands[state.seat], state.trick);
  if (!legal.some(candidate => candidate.id === cardId)) {
    throw new Error(`在当前公开牌桌下 ${cardId} 不是合法出牌`);
  }

  const hands = { ...state.hands };
  hands[state.seat] = hands[state.seat].filter(id => id !== cardId);
  const play = { seat: state.seat, card };
  const trick = [...state.trick, play];
  const next = {
    ...state,
    hands,
    trick,
    path: [...state.path, { seat: state.seat, cardId }],
  };

  if (trick.length < 3) return { ...next, seat: nextSeat(state.seat) };

  const winner = winningPlay(trick, state.trump);
  const wins = state.wins.map((count, seat) => count + Number(seat === winner.seat));
  const completedTrick = {
    cards: trick.map(item => ({ seat: item.seat, card: { ...item.card } })),
    winner: winner.seat,
    trump: state.trump,
    nextTrump: winner.card.suit,
  };

  return {
    ...next,
    trick: [],
    seat: winner.seat,
    trump: winner.card.suit,
    completed: state.completed + 1,
    wins,
    segmentHistory: [...state.segmentHistory, completedTrick],
  };
}

function legalChoiceIds(state) {
  return legalCards(state.hands[state.seat], state.trick)
    .map(card => card.id)
    .sort(compareCardIds);
}

/**
 * Synthesize one deterministic public strategy for the information set carried
 * by `states`. Every state in the list has the same public path; hidden splits
 * may differ. A player choice is chosen once for the whole belief set.
 */
function synthesize(states, target) {
  if (states.length === 0) return { ok: false, responses: {} };
  const state = states[0];

  if (state.completed === 3) {
    return state.wins[0] === target ? { ok: true, responses: {} } : { ok: false, responses: {} };
  }
  if (state.wins[0] > target || state.wins[0] + (3 - state.completed) < target) {
    return { ok: false, responses: {} };
  }

  if (state.seat === 0) {
    const key = pathKey(state.path);
    for (const cardId of legalChoiceIds(state)) {
      const nextStates = states.map(world => applyMove(world, cardId));
      const continuation = synthesize(nextStates, target);
      if (continuation.ok) {
        return { ok: true, responses: { [key]: cardId, ...continuation.responses } };
      }
    }
    return { ok: false, responses: {} };
  }

  const actor = state.seat;
  const branches = new Map();
  for (const world of states) {
    for (const card of legalCards(world.hands[actor], world.trick)) {
      const nextState = applyMove(world, card.id);
      const branch = branches.get(card.id) ?? [];
      branch.push(nextState);
      branches.set(card.id, branch);
    }
  }

  const responses = {};
  for (const branch of branches.values()) {
    const continuation = synthesize(branch, target);
    if (!continuation.ok) return { ok: false, responses: {} };
    Object.assign(responses, continuation.responses);
  }
  return { ok: true, responses };
}

function collectDecisionNodes(states, nodes = new Map()) {
  if (states.length === 0) return [...nodes.values()];
  const state = states[0];
  if (state.completed === 3) return [...nodes.values()];

  if (state.seat === 0) {
    const key = pathKey(state.path);
    const legalCardIds = legalChoiceIds(state);
    if (!nodes.has(key)) {
      nodes.set(key, {
        key,
        path: state.path.map(play => ({ ...play })),
        legalCardIds,
      });
    }
    for (const cardId of legalCardIds) {
      collectDecisionNodes(states.map(world => applyMove(world, cardId)), nodes);
    }
    return [...nodes.values()];
  }

  const actor = state.seat;
  const branches = new Map();
  for (const world of states) {
    for (const card of legalCards(world.hands[actor], world.trick)) {
      const nextState = applyMove(world, card.id);
      const branch = branches.get(card.id) ?? [];
      branch.push(nextState);
      branches.set(card.id, branch);
    }
  }
  for (const branch of branches.values()) collectDecisionNodes(branch, nodes);
  return [...nodes.values()];
}

function makeCounterexample(state, target) {
  const playerWins = state.wins[0];
  return {
    kind: 'line',
    dealId: state.dealId,
    assignment: { 1: [...state.assignment[1]], 2: [...state.assignment[2]] },
    continuationPath: state.path.map(play => ({ ...play })),
    continuationTricks: state.segmentHistory.map(trick => ({
      ...trick,
      cards: trick.cards.map(play => ({ seat: play.seat, card: { ...play.card } })),
    })),
    playerWins,
    target,
    outcome: playerWins < target ? 'undershoot' : 'overshoot',
  };
}

function findRefutation(states, responses, target) {
  if (states.length === 0) return null;
  const state = states[0];

  if (state.completed === 3) {
    return state.wins[0] === target ? null : makeCounterexample(state, target);
  }

  if (state.seat === 0) {
    const key = pathKey(state.path);
    const legalIds = legalChoiceIds(state);
    let cardId = responses[key];
    if (!cardId) {
      if (legalIds.length === 1) cardId = legalIds[0];
      else {
        return { kind: 'incomplete-policy', key, path: state.path.map(play => ({ ...play })) };
      }
    }
    if (!legalIds.includes(cardId)) {
      return {
        kind: 'illegal-policy',
        key,
        cardId,
        legalCardIds: legalIds,
        path: state.path.map(play => ({ ...play })),
      };
    }
    return findRefutation(states.map(world => applyMove(world, cardId)), responses, target);
  }

  const actor = state.seat;
  const branches = new Map();
  for (const world of states) {
    for (const card of legalCards(world.hands[actor], world.trick)) {
      const nextState = applyMove(world, card.id);
      const branch = branches.get(card.id) ?? [];
      branch.push(nextState);
      branches.set(card.id, branch);
    }
  }

  for (const branch of branches.values()) {
    const counterexample = findRefutation(branch, responses, target);
    if (counterexample) return counterexample;
  }
  return null;
}

export function findPolicyRefutation(report, leadId, responses) {
  const rootStates = report.deals.map(deal => applyMove(createWorld(report, deal), leadId));
  return findRefutation(rootStates, responses ?? {}, report.target);
}

export function defaultPolicyResponses(opening) {
  const responses = {};
  for (const node of opening.decisionNodes) responses[node.key] = node.legalCardIds[0];
  if (opening.strategy?.responses) Object.assign(responses, opening.strategy.responses);
  return responses;
}

export function fixedPreferenceResponses(opening, preferredId) {
  if (!opening.leadId || preferredId === opening.leadId) {
    throw new Error('固定后续应对必须选择起手之外的剩余牌');
  }
  const responses = {};
  for (const node of opening.decisionNodes) {
    responses[node.key] = node.legalCardIds.includes(preferredId)
      ? preferredId
      : node.legalCardIds[0];
  }
  return responses;
}

export function responseMapForChoice(opening, choice) {
  if (choice === 'solver') {
    if (!opening.strategy) throw new Error('该起手没有求解器统一公开应对');
    return { ...opening.strategy.responses };
  }
  if (typeof choice === 'string' && choice.startsWith('fixed:')) {
    return fixedPreferenceResponses(opening, choice.slice('fixed:'.length));
  }
  throw new Error('未知的具体应对方案');
}

function analyzeOpening(analysis, leadId) {
  const rootStates = analysis.deals.map(deal => applyMove(createWorld(analysis, deal), leadId));
  const publicSolution = synthesize(rootStates, analysis.target);

  const perfectResults = analysis.deals.map(deal => {
    const perfectRoot = [applyMove(createWorld(analysis, deal), leadId)];
    return synthesize(perfectRoot, analysis.target);
  });
  const perfectPossibleForEveryDeal = perfectResults.every(result => result.ok);
  const perfectImpossibleDealIds = analysis.deals
    .filter((_, index) => !perfectResults[index].ok)
    .map(deal => deal.id);

  const status = publicSolution.ok
    ? 'public-guaranteed'
    : perfectPossibleForEveryDeal
      ? 'perfect-only'
      : 'doomed';

  const strategy = publicSolution.ok
    ? { leadId, responses: { ...publicSolution.responses } }
    : null;
  const counterexample = strategy
    ? findPolicyRefutation(analysis, leadId, strategy.responses)
    : null;

  return {
    leadId,
    status,
    publicGuaranteed: publicSolution.ok,
    perfectInfo: {
      possibleForEveryDeal: perfectPossibleForEveryDeal,
      impossibleDealIds: perfectImpossibleDealIds,
      byDeal: analysis.deals.map((deal, index) => ({
        dealId: deal.id,
        guaranteed: perfectResults[index].ok,
        responses: perfectResults[index].ok ? { ...perfectResults[index].responses } : null,
      })),
    },
    perfectInfoPossibleForEveryDeal: perfectPossibleForEveryDeal,
    perfectImpossibleDealIds,
    strategy,
    verification: strategy ? { guaranteed: counterexample === null, counterexample } : null,
    decisionNodes: collectDecisionNodes(rootStates),
  };
}

/**
 * Analyze the exact moment immediately before the player leads trick four.
 *
 * Input is a minimal public projection:
 * { ownHand: string[], history: TrickHistory[], trump: Suit, target: 0..3 }
 * It deliberately has no seed and no opponent hand fields.
 */
export function analyzeFourthTrick(input) {
  if (!input || typeof input !== 'object') throw new Error('缺少第四墩推演输入');
  const target = input.target;
  if (!Number.isInteger(target) || target < 0 || target > 3) {
    throw new Error('后半契约目标须是 0 至 3 的整数');
  }
  const ownHand = [...new Set(input.ownHand ?? [])];
  if (ownHand.length !== 3) throw new Error('本席剩余牌应为三张');

  const { deals, currentTrump } = enumerateCompatibleDeals(ownHand, input.history);
  const trump = input.trump ?? currentTrump;
  if (!isSuit(trump)) throw new Error('当前主色无效');
  if (trump !== currentTrump) throw new Error('当前主色与前三墩公开换主链不一致');
  if (deals.length === 0) throw new Error('没有任何分牌能合法走完已公开的前三墩');

  const analysis = {
    version: 1,
    stage: 'fourth-trick-lead',
    target,
    trump,
    ownHand: [...ownHand].sort(compareCardIds),
    compatibleDealCount: deals.length,
    deals,
    history: input.history,
  };
  analysis.openings = analysis.ownHand.map(leadId => analyzeOpening(analysis, leadId));
  return analysis;
}

export function analyzePracticeTable(table, target = table.contracts?.[0]?.[1]) {
  if (!table || table.history?.length !== 3) throw new Error('只可在已完成前三墩后推演第四墩');
  if (table.trick?.length !== 0 || table.seat !== 0) {
    throw new Error('须停在本席刚要领出第四墩：牌桌无未完成墩且轮到本席');
  }
  return analyzeFourthTrick({
    ownHand: table.hands[0],
    history: table.history,
    trump: table.trump,
    target,
  });
}
