export function showReview(ui, review) {
  ui.review.hidden=!review;
  if (!review) return;
  ui.slider.max=review.frames.length-1;
  ui.slider.value=review.index;
  ui.cursor.textContent=`${review.index} / ${ui.slider.max} 帧`;
}
