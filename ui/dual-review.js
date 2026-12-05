import { seatNames } from '../domain/turn.js';

function cardButton(card) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'card';
  button.disabled = true;
  button.dataset.suit = card.suit;
  button.textContent = card.label;
  return button;
}

function renderUnique(ui, review) {
  const result = review.resolution;
  const frame = review.frames[review.index] ?? review.frames.at(-1);
  ui.error.textContent = '';
  ui.play.hidden = false;
  ui.trump.textContent = `${frame.trumpLabel}为主`;
  ui.turn.textContent = frame.complete
    ? '六墩已结约'
    : `第 ${frame.history.length + 1} 墩 · 轮到${frame.seatName} · 回放帧 ${review.index} / ${review.frames.length - 1}`;

  ui.table.replaceChildren(...seatNames.map((name, seat) => {
    const play = frame.trick.find(item => item.seat === seat);
    const item = document.createElement('div');
    if (play) {
      item.textContent = `${name} · ${play.card.label} → 报${play.reportLabel}${play.reportSource === 'inferred' ? '（补出）' : ''}`;
      item.dataset.suit = play.report;
    } else {
      item.textContent = `${name} · 余 ${frame.remainingSizes[seat]} 张`;
    }
    return item;
  }));

  ui.wins.textContent = frame.contracts
    .map((goals, seat) => `${seatNames[seat]} 承诺 ${goals.join(' / ')} · 实得 ${frame.wins[seat].join(' / ')}`)
    .join('；');

  const playedIds = new Set([
    ...frame.history.flatMap(trick => trick.cards.map(play => play.card.id)),
    ...frame.trick.map(play => play.card.id),
  ]);
  ui.hand.replaceChildren(...result.record.hands[0]
    .filter(card => !playedIds.has(card.id))
    .map(cardButton));

  ui.history.replaceChildren(...frame.history.map(trick => {
    const row = document.createElement('li');
    const plays = trick.cards.map(play =>
      `${seatNames[play.seat]} ${play.card.label} → 报${play.reportLabel}${play.reportSource === 'inferred' ? '（补）' : ''}`);
    row.textContent =
      `第${trick.index + 1}墩（${trick.half === 0 ? '上半' : '下半'}）· 首${trick.leadLabel} · ${trick.trumpLabel}主｜` +
      `${plays.join(' / ')} → ${trick.winnerName}赢，下墩${trick.nextTrumpLabel}主`;
    return row;
  }));

  if (frame.scores) {
    ui.scores.replaceChildren(...frame.rankings.map(item => {
      const row = document.createElement('li');
      row.textContent = `第 ${item.rank} 名 · ${seatNames[item.seat]} · ${item.score} 分 · 承诺 ${frame.contracts[item.seat].join(' / ')} · 实得 ${frame.wins[item.seat].join(' / ')}`;
      return row;
    }));
  } else {
    ui.scores.replaceChildren();
  }
}

function renderDiagnostic(ui, review) {
  const result = review.resolution;
  ui.play.hidden = true;
  ui.hand.replaceChildren();
  ui.table.replaceChildren();
  ui.scores.replaceChildren();
  ui.wins.textContent = '';
  ui.error.textContent = result.summary;

  const row = document.createElement('li');
  if (result.status === 'ambiguous' && result.ambiguity) {
    const a = result.ambiguity;
    row.textContent =
      `最早仍说不准的报色：第 ${a.playNumber} 张（第 ${a.trickNumber} 墩${a.slotLabel}）${a.seatName} · ${a.cardLabel}；` +
      `可行选择：${a.choiceLabels.join(' / ')}。整份记录共有 ${result.solutionCount} 套合法补记，待记录员补证后再重播。`;
  } else if (result.status === 'impossible' && result.firstError) {
    const e = result.firstError;
    row.textContent =
      `第一次无法解释的位置：第 ${e.position.playNumber} 张 / 第 ${e.position.trickNumber} 墩` +
      `${e.position.stage === 'trick-record' ? '墩记' : '出牌'}；${e.message}`;
  } else {
    row.textContent = result.summary;
  }
  ui.history.replaceChildren(row);
}

export function showDualReview(ui, review) {
  const result = review.resolution;
  ui.review.hidden = false;
  const max = Math.max(0, review.frames.length - 1);
  ui.slider.max = String(max);
  ui.slider.value = String(review.index ?? 0);
  ui.slider.disabled = review.frames.length === 0;
  ui.cursor.textContent = review.frames.length
    ? `双印记回放帧 ${review.index} / ${max}`
    : '没有可逐步重播的唯一补记';

  if (result.status === 'unique') renderUnique(ui, review);
  else renderDiagnostic(ui, review);
}
