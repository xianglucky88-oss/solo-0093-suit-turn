import { createEscrowTable } from '../../domain/escrow/table.js';
import { playEscrowCard, replayEscrow } from '../../domain/escrow/play.js';
import { escrowPublicView } from '../../domain/escrow/view.js';
import { readEscrowForm, defaultEscrowForm } from './form.js';
import { showEscrowTable, showEscrowLedger, showEscrowFinish } from './views.js';
import { showEscrowHands } from './hand-view.js';
import { saveEscrowRound, loadEscrowRound } from './record-file.js';

const root = document.querySelector('[data-escrow]');
if (root) initEscrow(root);

function fillDefaults(root) {
  ['A', 'B', 'C'].forEach((seat, index) => {
    root.querySelector(`[data-hand="${seat}"]`).value = JSON.stringify(defaultEscrowForm.hands[index]);
    root.querySelector(`[data-pledge="${seat}"]`).value = defaultEscrowForm.contracts[index].join(' ');
  });
  root.querySelector('[data-opening-trump]').value = defaultEscrowForm.openingTrump;
  for (const [suit, deadline] of Object.entries(defaultEscrowForm.deadlines)) {
    root.querySelector(`[data-deadline="${suit}"]`).value = String(deadline);
  }
}

function initEscrow(root) {
  fillDefaults(root);
  const error = root.querySelector('[data-escrow-error]');
  let state = null;       // { spec, table, tricks, frames }
  let review = null;      // { frames, index }

  function paint() {
    error.textContent = '';
    try {
      const frame = review ? review.frames[review.index] : state?.table;
      if (!frame) {
        root.querySelector('[data-escrow-save]').disabled = true;
        root.querySelector('[data-escrow-history]').replaceChildren();
        root.querySelector('[data-escrow-claims]').replaceChildren();
        root.querySelector('[data-escrow-wins]').replaceChildren();
        root.querySelector('[data-escrow-scores]').replaceChildren();
        root.querySelector('[data-escrow-table]').replaceChildren();
        root.querySelector('[data-escrow-hands]').replaceChildren();
        root.querySelector('[data-escrow-review]').hidden = true;
        return;
      }
      const view = escrowPublicView(frame);
      root.querySelector('[data-escrow-save]').disabled = !state || review !== null;
      showEscrowTable(root, view);
      showEscrowLedger(root, view);
      showEscrowFinish(root, view);
      showEscrowHands(root, view, review, onPlay);
      const reviewBox = root.querySelector('[data-escrow-review]');
      reviewBox.hidden = !review;
      if (review) {
        const slider = root.querySelector('[data-escrow-slider]');
        slider.max = review.frames.length - 1;
        slider.value = review.index;
        root.querySelector('[data-escrow-cursor]').textContent = `${review.index} / ${slider.max} 墩`;
      }
    } catch (caught) {
      error.textContent = caught.message;
    }
  }

  function onPlay(seat, cardId) {
    if (!state || review) return;
    try {
      state.table = playEscrowCard(state.table, seat, cardId);
      if (state.table.trick.length === 0) {
        // 一墩结算：从历史末项重组成三张牌的墩记录，保证可整墩重放。
        const finished = state.table.history.at(-1);
        state.tricks.push(finished.cards.map(play => play.card.id));
        state.frames.push(state.table);
      }
      paint();
    } catch (caught) {
      error.textContent = caught.message;
    }
  }

  root.querySelector('[data-escrow-start]').addEventListener('click', () => {
    try {
      const spec = readEscrowForm(root);
      const table = createEscrowTable(spec);
      state = { spec, table, tricks: [], frames: [table] };
      review = null;
      paint();
    } catch (caught) {
      error.textContent = caught.message;
    }
  });

  root.querySelector('[data-escrow-reset]').addEventListener('click', () => {
    state = null;
    review = null;
    paint();
  });

  root.querySelector('[data-escrow-save]').addEventListener('click', () => {
    if (state) saveEscrowRound(state.spec, state.tricks);
  });

  root.querySelector('[data-escrow-file]').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const imported = await loadEscrowRound(file);
      state = { spec: imported.spec, table: imported.frames.at(-1), tricks: imported.tricks, frames: imported.frames };
      review = { frames: imported.frames, index: imported.frames.length - 1 };
      paint();
    } catch (caught) {
      error.textContent = caught.message;
    }
  });

  root.querySelector('[data-escrow-slider]').addEventListener('input', event => {
    if (!review) return;
    review.index = Number(event.target.value);
    paint();
  });
  root.querySelector('[data-escrow-close-review]').addEventListener('click', () => {
    review = null;
    paint();
  });

  paint();
}
