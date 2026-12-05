import { ui } from './elements.js';
import { readCommit } from './commit.js';
import { startRound, playerMove } from './round.js';
import { publicView } from '../domain/public-view.js';
import { legalCards } from '../domain/legal-cards.js';
import { showHand } from './hand-view.js';
import { showTable } from './table-view.js';
import { showLedger } from './ledger.js';
import { showFinish } from './finish-view.js';
import { loadRound, saveRound } from './record-file.js';
import { showReview } from './review-control.js';
import { createPractice, applyPracticeAction } from '../domain/practice.js';
import { choosePracticeAction } from '../domain/practice-bot.js';
import { buildSetupForm, readSetup, fillExample } from './practice-setup.js';
import { showPractice } from './practice-view.js';
let round=null;
let review=null;
let revision=0;
let practice=null;
function paint() {
  ui.error.textContent='';
  const frame=review ? review.frames[review.index] : round?.table;
  ui.play.hidden=!frame;
  ui.save.disabled=!round;
  showReview(ui,review);
  showPractice(ui,practice,{ onAction:practiceAction, onDelegate:delegatePractice });
  try {
    if (!frame) { ui.history.replaceChildren(); ui.scores.replaceChildren(); showHand(ui.hand,readCommit(ui).hand,[],()=>{}); return; }
    const view=publicView(frame);
    const legal=!review && !frame.scores ? legalCards(view.ownCards,frame.trick).map(card=>card.id) : [];
    showHand(ui.hand,view.ownCards,legal,id=>{ revision++; round=playerMove(round,id); paint(); });
    showTable(ui,view);
    showLedger(ui,view);
    showFinish(ui,view);
  } catch (error) { ui.hand.replaceChildren(); ui.error.textContent=error.message; }
}
function practiceAction(action) {
  try { revision++; practice=applyPracticeAction(practice,action); }
  catch (error) { ui.error.textContent=error.message; }
  paint();
}
function delegatePractice() {
  const action=choosePracticeAction(practice);
  if (!action) return;
  practiceAction(action);
}
buildSetupForm();
ui.practiceStart.onclick=()=>{
  try { revision++; practice=createPractice(readSetup()); }
  catch (error) { ui.error.textContent=error.message; }
  paint();
};
ui.practiceRestart.onclick=()=>{
  if (!practice) return;
  revision++; practice=createPractice(practice.setup); paint();
};
ui.practiceExample.onclick=()=>{ fillExample(); paint(); };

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
