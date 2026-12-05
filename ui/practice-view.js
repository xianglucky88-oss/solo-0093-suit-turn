import { cardById } from '../domain/deck.js';
import { suitNames } from '../domain/suits.js';
import { legalPracticeActions, practiceSeatNames } from '../domain/practice.js';
import { canDelegate } from '../domain/practice-bot.js';
import { cardLabel } from './card-label.js';

function actionLabel(action) {
  if (action.kind === 'hand') return `打出 ${cardLabel(cardById.get(action.card))}`;
  return `拿架 ${cardLabel(cardById.get(action.take))} · 押回 ${cardLabel(cardById.get(action.give))}`;
}

function handLabel(hand) { return hand.length ? hand.map(id => cardLabel(cardById.get(id))).join('、') : '空'; }

export function showPractice(ui, table, { onAction, onDelegate }) {
  ui.practiceBoard.hidden = !table;
  if (!table) return;
  ui.practiceTrump.textContent = `${suitNames[table.trump]}为主`;
  ui.practiceTurn.textContent = table.finished
    ? `两墩打完 · 实际赢家 ${winnerText(table)}`
    : `第 ${table.history.length + 1} 墩 · 轮到 ${practiceSeatNames[table.seat]}`;
  ui.practiceSeats.replaceChildren(...practiceSeatNames.map((name, seat) => {
    const play = table.trick.find(item => item.seat === seat);
    const row = document.createElement('li');
    row.textContent = `${name} · 手牌 ${handLabel(table.hands[seat])}${play ? ` · 本墩出 ${cardLabel(play.card)}` : ''}`;
    if (!table.finished && seat === table.seat) row.dataset.active = '';
    return row;
  }));
  ui.practiceRackView.textContent = table.rack.length ? `架牌 ${table.rack.map(id => cardLabel(cardById.get(id))).join('、')}` : '架牌 空';
  const actions = table.finished ? [] : legalPracticeActions(table);
  const delegate = canDelegate(table);
  const buttons = actions.map(action => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = actionLabel(action);
    button.onclick = () => onAction(action);
    return button;
  });
  if (delegate) {
    const help = document.createElement('button');
    help.type = 'button';
    help.className = 'delegate';
    help.textContent = `请电脑替 ${practiceSeatNames[table.seat]} 走一步`;
    help.onclick = () => onDelegate();
    buttons.push(help);
  }
  ui.practiceActions.replaceChildren(...buttons);
  ui.practiceHistory.replaceChildren(...table.history.map((trick, index) => {
    const row = document.createElement('li');
    row.textContent = `第 ${index + 1} 墩 · ${suitNames[trick.trump]}主 · ${trick.cards.map(item => `${practiceSeatNames[item.seat]} ${cardLabel(item.card)}`).join(' / ')} → ${practiceSeatNames[trick.winner]}赢 · 下墩${suitNames[trick.nextTrump]}主`;
    return row;
  }));
  const winnerRows = table.finished ? [winnerRow(winnerText(table))] : [];
  ui.practiceWinner.replaceChildren(...winnerRows);
}

function winnerRow(text) {
  const row = document.createElement('li');
  row.textContent = `实际赢家 ${text}`;
  return row;
}

function winnerText(table) {
  const most = Math.max(...table.wins);
  const leaders = practiceSeatNames.filter((_, seat) => table.wins[seat] === most);
  return leaders.map(name => `${name}（${table.wins[practiceSeatNames.indexOf(name)]} 墩）`).join('、');
}
