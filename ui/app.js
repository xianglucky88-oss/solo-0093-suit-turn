import { ui } from './elements.js';
import { readCommit } from './commit.js';
import { startRound, playerMove, playerMerge } from './round.js';
import { publicView } from '../domain/public-view.js';
import { legalCards } from '../domain/legal-cards.js';
import { showHand } from './hand-view.js';
import { showTable } from './table-view.js';
import { showLedger } from './ledger.js';
import { showFinish } from './finish-view.js';
import { showMerge } from './merge-view.js';
import { loadRound, saveRound } from './record-file.js';
import { showReview } from './review-control.js';
let round=null;
let review=null;
let revision=0;
function paint() {
  ui.error.textContent='';
  const frame=review ? review.frames[review.index] : round?.table;
  ui.play.hidden=!frame;
  ui.save.disabled=!round;
  showReview(ui,review);
  try {
    if (!frame) { ui.history.replaceChildren(); ui.scores.replaceChildren(); ui.merge.hidden=true; ui.merge.replaceChildren(); showHand(ui.hand,readCommit(ui).hand,[],()=>{}); return; }
    const view=publicView(frame);
    showMerge(ui.merge, frame, {
      interactive: !review,
      onPair: pair => {
        try {
          revision++;
          round=playerMerge(round,pair);
          paint();
        } catch (error) {
          ui.error.textContent=error.message;
        }
      },
    });
    if (frame.merge) {
      showHand(ui.hand, [], [], () => {});
    } else {
      const legal=!review && !frame.scores ? legalCards(view.ownCards,frame.trick).map(card=>card.id) : [];
      showHand(ui.hand,view.ownCards,legal,id=>{
        try {
          revision++;
          round=playerMove(round,id);
          paint();
        } catch (error) {
          ui.error.textContent=error.message;
        }
      });
    }
    showTable(ui,view);
    showLedger(ui,view);
    showFinish(ui,view);
  } catch (error) { ui.hand.replaceChildren(); ui.error.textContent=error.message; }
}
ui.seed.onchange=()=>{ if (!round&&!review) paint(); };
ui.commit.onsubmit=event=>{ event.preventDefault(); try { const next=startRound(readCommit(ui)); revision++; round=next; review=null; paint(); } catch (error) { ui.error.textContent=error.message; } };
ui.preview.onclick=()=>{ revision++; round=null; review=null; paint(); };
ui.save.onclick=()=>saveRound(round);
ui.file.onchange=async()=>{
  const file=ui.file.files[0];
  if (!file) return;
  ui.file.value='';
  const token=++revision;
  try { const imported=await loadRound(file); if (token!==revision) return; review={...imported,index:imported.frames.length-1}; paint(); }
  catch (error) { if (token===revision) ui.error.textContent=error.message; }
};
ui.slider.oninput=()=>{ review.index=Number(ui.slider.value); paint(); };
ui.closeReview.onclick=()=>{ revision++; review=null; paint(); };
paint();
