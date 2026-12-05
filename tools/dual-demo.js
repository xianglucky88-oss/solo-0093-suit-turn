// 双印记简记回顾的业务演示：使用随仓库提供的三套简记验证唯一补记、多解分歧和首错定位。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolveDualLedger, formatDualResolutionText } from '../domain/dual-ledger.js';
import { deck } from '../domain/deck.js';
import { showDualReview } from '../ui/dual-review.js';

const sampleUrl = name => new URL(`./sample-dual-${name}.json`, import.meta.url);
async function sample(name) {
  return JSON.parse(await readFile(sampleUrl(name), 'utf8'));
}

const unique = resolveDualLedger(await sample('unique'));
assert.equal(unique.status, 'unique');
assert.equal(unique.completionByPlay[4].cardId, 'leaf-3');
assert.equal(unique.completionByPlay[4].reported, 'ember');
assert.equal(unique.completionByPlay[4].inferred, true);
assert.equal(unique.frames.length, 19);
assert.equal(unique.complete, true);
assert.deepEqual(unique.tricks.map(t => t.winner), [2, 1, 2, 2, 2, 1]);
assert.deepEqual(unique.tricks.map(t => t.nextTrump), ['ember', 'leaf', 'wave', 'wave', 'ember', 'wave']);
assert.deepEqual(unique.scores, [-4, 10, 0]);
assert.deepEqual(unique.rankings.map(item => item.seat), [1, 2, 0]);
assert.equal(unique.tricks[1].cards[1].reportSource, 'inferred');
console.log('通过 · 唯一补记样例：leaf-3 补报火（第二印记），六墩得分 -4 / 10 / 0');
console.log(formatDualResolutionText(unique).split('\n').slice(0, 2).join('\n'));

const ambiguous = resolveDualLedger(await sample('ambiguous'));
assert.equal(ambiguous.status, 'ambiguous');
assert.equal(ambiguous.solutionCount, 2);
assert.equal(ambiguous.ambiguity.playIndex, 15);
assert.equal(ambiguous.ambiguity.cardId, 'wave-4');
assert.deepEqual(ambiguous.ambiguity.choices, ['wave', 'leaf']);
assert.deepEqual(ambiguous.ambiguity.choiceLabels, ['潮', '叶']);
assert.equal(ambiguous.frames.length, 0);
console.log('通过 · 多解样例：最早分歧在第 16 张潮4，可行报色潮 / 叶，等待补证');

const impossible = resolveDualLedger(await sample('impossible'));
assert.equal(impossible.status, 'impossible');
assert.equal(impossible.firstError.code, 'winner-mismatch');
assert.equal(impossible.firstError.position.playNumber, 3);
assert.equal(impossible.firstError.position.trickNumber, 1);
console.log('通过 · 无解样例：第 1 墩墩记赢家错误，首次位置为第 3 张出牌/首墩闭墩处');

// 同点先出优先：首张 ember-2 与第三张借第二印记报 ember 的 wave-2 同点同色，首张赢。
const rest = deck.map(card => card.id).filter(id => !['ember-2', 'leaf-1', 'wave-2'].includes(id));
const tieRecord = {
  version: 2,
  kind: 'dual-mark-ledger',
  openingTrump: 'wave',
  contracts: [[1, 1], [1, 1], [1, 1]],
  hands: [
    ['ember-2', ...rest.slice(0, 5)],
    ['leaf-1', ...rest.slice(5, 10)],
    ['wave-2', ...rest.slice(10, 15)],
  ],
  marks: { 'ember-2': 'wave', 'wave-2': 'ember' },
  plays: [
    { card: 'ember-2', report: 'ember' },
    { card: 'leaf-1', report: 'leaf' },
    { card: 'wave-2', report: 'ember' },
  ],
  tricks: [{ winner: 0, nextTrump: 'wave' }],
};
const tie = resolveDualLedger(tieRecord);
assert.equal(tie.status, 'unique', tie.summary);
assert.equal(tie.tricks[0].winner, 0);
assert.equal(tie.tricks[0].nextTrump, 'wave'); // 赢牌是双印记牌，改用未报的潮印作新主。
console.log('通过 · 判墩边界：同点同报色先出者赢；双印记赢家以未报印记换主');

// 中途停记：只给前五张（首墩完整、第二墩两张），仍按实际整份前缀核对且不结算。
const partialInput = await sample('unique');
const partial = resolveDualLedger({
  ...partialInput,
  plays: partialInput.plays.slice(0, 5),
  tricks: partialInput.tricks.slice(0, 1),
});
assert.equal(partial.status, 'unique');
assert.equal(partial.complete, false);
assert.equal(partial.scores, null);
assert.equal(partial.frames.length, 6);
assert.equal(partial.frames.at(-1).history.length, 1);
assert.equal(partial.frames.at(-1).trick.length, 2);
console.log('通过 · 中途停记：前五张前缀唯一补记，停在第二墩中途且不提前计分');

// 轻量 DOM 冒烟：不依赖浏览器，验证双印记回顾视图能渲染唯一帧与两类诊断。
globalThis.document = {
  createElement: () => ({ className: '', type: '', disabled: false, dataset: {}, textContent: '', replaceChildren() {} }),
};
function fakeUi() {
  return Object.fromEntries(['review','slider','cursor','play','trump','turn','table','wins','hand','history','scores','error']
    .map(id => [id, {
      id, hidden: false, disabled: false, value: '', max: '', textContent: '', dataset: {}, children: [],
      replaceChildren(...nodes) { this.children = nodes; },
    }]));
}
const finalUi = fakeUi();
showDualReview(finalUi, { kind: 'dual', resolution: unique, frames: unique.frames, index: unique.frames.length - 1 });
assert.equal(finalUi.history.children.length, 6);
assert.equal(finalUi.scores.children.length, 3);
assert.equal(finalUi.slider.disabled, false);
const midUi = fakeUi();
showDualReview(midUi, { kind: 'dual', resolution: unique, frames: unique.frames, index: 5 });
assert.equal(midUi.table.children.length, 3);
assert.equal(midUi.history.children.length, 1);
assert.match(midUi.turn.textContent, /第 2 墩/);
for (const [name, result] of [['ambiguous', ambiguous], ['impossible', impossible]]) {
  const ui = fakeUi();
  showDualReview(ui, { kind: 'dual', resolution: result, frames: result.frames, index: 0 });
  assert.equal(ui.history.children.length, 1, name);
  assert.equal(ui.slider.disabled, true, name);
  assert.ok(ui.error.textContent.includes(result.status === 'ambiguous' ? '最早仍说不准' : '第一次无法'));
}
console.log('通过 · UI 回顾渲染冒烟：唯一帧、中途帧、多解诊断与无解定位均可生成');

console.log('\n双印记回顾演示全部通过。');
