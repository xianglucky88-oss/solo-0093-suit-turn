import { cardById } from './deck.js';
import { suits } from './suits.js';
import { applyPracticeAction, legalPracticeActions, practiceSeats } from './practice.js';

function suitOrder(suit) { return suits.indexOf(suit); }

function cardKey(card) { return card.rank * suits.length + suitOrder(card.suit); }

export function comparePracticeActions(left, right) {
  const played = card => cardById.get(card.kind === 'hand' ? card.card : card.take);
  const returned = card => card.kind === 'hand' ? null : cardById.get(card.give);
  const byPlayed = cardKey(played(left)) - cardKey(played(right));
  if (byPlayed) return byPlayed;
  const a = returned(left);
  const b = returned(right);
  if (!a || !b) return (a ? 1 : 0) - (b ? 1 : 0);
  return cardKey(a) - cardKey(b);
}

function winsTheTrick(table, action, everyReply) {
  const next = applyPracticeAction(table, action);
  if (next.trick.length === practiceSeats) return next.history.at(-1).winner === table.seat;
  if (!everyReply) return null;
  return legalPracticeActions(next).every(reply => {
    const after = applyPracticeAction(next, reply);
    return after.history.at(-1).winner === table.seat;
  });
}

export function canDelegate(table) {
  return Boolean(table) && !table.finished && table.trick.length === practiceSeats - 2;
}

export function choosePracticeAction(table) {
  if (!canDelegate(table)) return null;
  const actions = legalPracticeActions(table);
  if (!actions.length) return null;
  const sure = actions.filter(action => winsTheTrick(table, action, true));
  const pool = sure.length ? sure : actions;
  return [...pool].sort(comparePracticeActions)[0];
}
