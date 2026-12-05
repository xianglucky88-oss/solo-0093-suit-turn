import { cardById, deck } from './deck.js';
import { removeCard } from './hands.js';
import { nextSeat } from './turn.js';
import { winningPlay } from './winner.js';
import { addWin } from './summary.js';
import { scoreContracts } from './scoring.js';

export const MERGE_BOUNDARY = 2;
export const MERGE_COLUMNS = 2;
const deckOrder = new Map(deck.map((card, index) => [card.id, index]));

export function isPairMove(move) {
  if (Array.isArray(move)) return move.length === MERGE_COLUMNS;
  if (move !== null && typeof move === 'object') {
    if (Array.isArray(move.pair) || Array.isArray(move.cards)) return true;
    if ((move.type === 'merge' || move.kind === 'merge')
      && ((move.first && move.second) || (move.third && move.fourth) || (move.a && move.b))) {
      return true;
    }
  }
  return false;
}

export function normalizePairMove(move) {
  let pair;
  if (Array.isArray(move)) pair = move;
  else if (Array.isArray(move?.pair)) pair = move.pair;
  else if (Array.isArray(move?.cards)) pair = move.cards.map(card => typeof card === 'string' ? card : card?.id);
  else if (move?.first && move?.second) pair = [move.first, move.second];
  else if (move?.third && move?.fourth) pair = [move.third, move.fourth];
  else if (move?.a && move?.b) pair = [move.a, move.b];
  else throw new Error('并墩出牌必须是两张不同手牌的有序配对');

  pair = pair.map(card => typeof card === 'string' ? card : card?.id);
  if (!Array.isArray(pair) || pair.length !== MERGE_COLUMNS) {
    throw new Error('并墩一次必须交有先后的两张牌');
  }
  if (pair[0] === pair[1] || pair.some(id => typeof id !== 'string' || !cardById.has(id))) {
    throw new Error('并墩配对必须是牌组中两张不同的手牌');
  }
  return [...pair];
}

export function columnLeadSuits(merge) {
  return merge.columns.map(column => column[0]?.card.suit ?? null);
}

function comparePairOption(a, b) {
  return a.rankSum - b.rankSum
    || a.deckOrders[0] - b.deckOrders[0]
    || a.deckOrders[1] - b.deckOrders[1];
}

/**
 * Enumerate every ordered pair from the remaining hand. For a response, a
 * pair is legal only when its number of followed columns is the maximum
 * attainable by any ordered pair. The leader has no established lead suits.
 */
export function enumerateMergePairs(hand, merge) {
  const cards = hand.map(id => cardById.get(id)).filter(Boolean);
  const leadSuits = columnLeadSuits(merge);
  const hasLeads = leadSuits.every(suit => suit !== null);
  const options = [];

  for (const first of cards) {
    for (const second of cards) {
      if (first.id === second.id) continue;
      const followedColumns = hasLeads
        ? Number(first.suit === leadSuits[0]) + Number(second.suit === leadSuits[1])
        : 0;
      options.push({
        ids: [first.id, second.id],
        cards: [first, second],
        followedColumns,
        rankSum: first.rank + second.rank,
        deckOrders: [deckOrder.get(first.id), deckOrder.get(second.id)],
      });
    }
  }
  return options;
}

export function legalMergePairs(hand, merge) {
  const options = enumerateMergePairs(hand, merge);
  if (!merge.columns[0].length) return options.sort(comparePairOption);
  const maximumFollowed = Math.max(...options.map(option => option.followedColumns));
  return options
    .filter(option => option.followedColumns === maximumFollowed)
    .sort(comparePairOption);
}

export function chooseMergePair(table) {
  if (!table.merge) throw new Error('当前不在并墩阶段');
  const options = legalMergePairs(table.hands[table.seat], table.merge);
  if (!options.length) throw new Error('当前手牌没有合法并墩配对');
  return [...options[0].ids];
}

export function beginMerge(table) {
  if (table.variant !== 'merge' || table.merge || table.scores) return table;
  if (table.history.length !== MERGE_BOUNDARY) return table;
  return {
    ...table,
    trick: [],
    merge: { leader: table.seat, columns: [[], []], actions: [] },
  };
}

function mergeHistoryRecord(column, plays, winner, trump) {
  return {
    kind: 'merge-column',
    column,
    cards: plays,
    winner: winner.seat,
    trump,
    nextTrump: winner.card.suit,
  };
}

export function playMergePair(table, move) {
  if (table.scores) throw new Error('这一局已经结约');
  if (!table.merge) {
    throw new Error('当前不是并墩阶段');
  }

  const pair = normalizePairMove(move);
  const seat = table.seat;
  const legal = legalMergePairs(table.hands[seat], table.merge);
  const option = legal.find(candidate => candidate.ids[0] === pair[0] && candidate.ids[1] === pair[1]);
  if (!option) {
    throw new Error('并墩配对必须达到当前手牌可实现的最大跟中列数');
  }

  // Validate and select before constructing any next state: a rejected pair
  // must not remove a card or leave a half-completed merge action.
  let hands = removeCard(table.hands, seat, pair[0]);
  hands = removeCard(hands, seat, pair[1]);

  const columns = table.merge.columns.map(column => [...column]);
  const action = {
    seat,
    pair: [...pair],
    plays: option.cards.map(card => ({ seat, card })),
  };
  columns[0].push({ seat, card: option.cards[0] });
  columns[1].push({ seat, card: option.cards[1] });
  const actions = [...table.merge.actions, action];
  const merge = { ...table.merge, columns, actions };

  if (columns[0].length < MERGE_COLUMNS + 1) {
    return { ...table, hands, merge, seat: nextSeat(seat), trick: [] };
  }

  // All three seats have supplied both columns. Settle only now; both columns
  // share the trump left by the second normal trick.
  const trump = table.trump;
  const firstWinner = winningPlay(columns[0], trump);
  const secondWinner = winningPlay(columns[1], trump);
  const firstRecord = mergeHistoryRecord(0, columns[0], firstWinner, trump);
  const secondRecord = mergeHistoryRecord(1, columns[1], secondWinner, trump);

  let wins = addWin(table.wins, firstWinner.seat, 0);
  wins = addWin(wins, secondWinner.seat, 1);

  const history = [...table.history, firstRecord, secondRecord];
  const scores = hands.every(hand => hand.length === 0)
    ? scoreContracts(table.contracts, wins)
    : null;

  return {
    ...table,
    hands,
    wins,
    history,
    trick: [],
    merge: null,
    seat: secondWinner.seat,
    trump: secondWinner.card.suit,
    scores,
  };
}

export const playMerge = playMergePair;
