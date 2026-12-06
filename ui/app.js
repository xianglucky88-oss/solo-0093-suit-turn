import { ui } from './elements.js';
import { readCommit } from './commit.js';
import { startRound, playerMove, confirmExchange, reviseExchange, enterSecondHalf } from './round.js';
import { publicView } from '../domain/public-view.js';
import { legalCards } from '../domain/legal-cards.js';
import { showHand } from './hand-view.js';
import { showTable } from './table-view.js';
import { showLedger } from './ledger.js';
import { showFinish } from './finish-view.js';
import { saveRound, loadRound } from './record-file.js';
import { showReview } from './review-control.js';
import { renderExchangePanel, renderExchangeResult } from './exchange-view.js';
import { renderSettlement } from './settlement-view.js';
import { readDraftFromForm } from './exchange-draft.js';

let round = null;
let review = null;
let revision = 0;

function paint() {
  ui.error.textContent = '';
  const frame = review ? review.frames[review.index] : round?.table;
  ui.play.hidden = !frame;
  ui.save.disabled = !round;
  showReview(ui, review);
  try {
    if (!frame) {
      ui.history.replaceChildren();
      ui.scores.replaceChildren();
      ui.settlementDetail.replaceChildren();
      ui.settlementDetail.hidden = true;
      ui.exchangePanel.hidden = true;
      showHand(ui.hand, readCommit(ui).hand, [], () => {});
      return;
    }

    const view = publicView(frame);
    const exchangeLocked = !review
      && (round?.phase === 'exchange' || round?.phase === 'exchange-result');
    const legal = !review && !frame.scores && !exchangeLocked
      ? legalCards(view.ownCards, frame.trick).map(card => card.id)
      : [];
    showHand(ui.hand, view.ownCards, legal, id => {
      revision += 1;
      round = playerMove(round, id);
      paint();
    });
    showTable(ui, view);
    showLedger(ui, view);
    showFinish(ui, view);

    if (!review && round?.phase === 'exchange') {
      ui.turn.textContent = '第三墩已结束 · 请密封交换下半场格';
    } else if (!review && round?.phase === 'exchange-result') {
      ui.turn.textContent = '配签结果已确认 · 请进入下半场';
    }

    if (review) {
      ui.exchangePanel.hidden = true;
      ui.reviewExchange.replaceChildren();
      if (review.raw.exchange) renderExchangeResult(ui.reviewExchange, review.raw.exchange);
      renderSettlement(ui.settlementDetail, {
        cellSettlement: review.raw.settlement ?? null,
        firstHalfScores: review.raw.firstHalfScores ?? null,
        exchangeResult: review.raw.exchange ?? null,
      });
    } else {
      renderExchangePanel(ui, round);
      renderSettlement(ui.settlementDetail, round?.cellSettlement
        ? {
            cellSettlement: round.cellSettlement,
            firstHalfScores: round.firstHalfScores,
            exchangeResult: round.exchange?.result ?? null,
          }
        : null);
    }
  } catch (error) {
    ui.hand.replaceChildren();
    ui.error.textContent = error.message;
  }
}

ui.seed.onchange = () => { if (!round && !review) paint(); };
ui.commit.onsubmit = event => {
  event.preventDefault();
  try {
    const next = startRound(readCommit(ui));
    revision++;
    round = next;
    review = null;
    paint();
  } catch (error) {
    ui.error.textContent = error.message;
  }
};
ui.preview.onclick = () => { revision++; round = null; review = null; paint(); };
ui.save.onclick = () => saveRound(round);
ui.file.onchange = async () => {
  const file = ui.file.files[0];
  if (!file) return;
  ui.file.value = '';
  const token = ++revision;
  try {
    const imported = await loadRound(file);
    if (token !== revision) return;
    review = { ...imported, index: imported.frames.length - 1 };
    paint();
  } catch (error) {
    if (token === revision) ui.error.textContent = error.message;
  }
};
ui.slider.oninput = () => { review.index = Number(ui.slider.value); paint(); };
ui.closeReview.onclick = () => { revision++; review = null; paint(); };

ui.exchangeForm.onsubmit = event => {
  event.preventDefault();
  try {
    const draft = readDraftFromForm(ui.exchangeForm);
    round = confirmExchange(round, draft);
    paint();
  } catch (error) {
    ui.error.textContent = error.message;
  }
};
ui.reviseExchange.onclick = () => {
  try {
    round = reviseExchange(round);
    paint();
  } catch (error) {
    ui.error.textContent = error.message;
  }
};
ui.enterSecond.onclick = () => {
  try {
    round = enterSecondHalf(round);
    paint();
  } catch (error) {
    ui.error.textContent = error.message;
  }
};

paint();
