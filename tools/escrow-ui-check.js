// 用最小 DOM 桩驱动 ui/escrow/escrow-app.js，验证浏览器接线（不依赖真实浏览器）。
import assert from 'node:assert/strict';

const listeners = new Map();
class El {
  constructor(tag = 'div') {
    this.tag = tag;
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.value = '';
    this.textContent = '';
    this.hidden = false;
    this.disabled = false;
    this.files = [];
    this._listeners = {};
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  addEventListener(type, fn) { this._listeners[type] = fn; listeners.get(this).push([type, fn]); }
  click() { if (this.onclick) this.onclick(); else this._listeners.click?.(); }
  querySelector(selector) { return queryOne(this, selector); }
  querySelectorAll(selector) { return queryAll(this, selector); }
}
function parseAttr(selector) {
  const attrMatch = selector.match(/\[data-([\w-]+)(?:=["']([^"']+)["'])?\]/);
  if (attrMatch) return { kind: 'data', name: attrMatch[1], value: attrMatch[2] };
  return null;
}
function matchOne(el, selector) {
  const attr = parseAttr(selector);
  if (!attr) return false;
  if (attr.value === undefined) return Object.hasOwn(el.dataset, attr.name);
  return el.dataset[attr.name] === attr.value;
}
function walk(el, out = []) {
  for (const child of el.children) { out.push(child); walk(child, out); }
  return out;
}
function queryAll(root, selector) {
  return [root, ...walk(root)].filter(el => matchOne(el, selector));
}
function queryOne(root, selector) {
  return queryAll(root, selector)[0] ?? null;
}

function makeRoot() {
  const root = new El('section');
  root.dataset.escrow = '';
  const selectors = [
    '[data-hand="A"]', '[data-hand="B"]', '[data-hand="C"]',
    '[data-pledge="A"]', '[data-pledge="B"]', '[data-pledge="C"]',
    '[data-opening-trump]',
    '[data-deadline="ember"]', '[data-deadline="wave"]', '[data-deadline="leaf"]',
    '[data-escrow-start]', '[data-escrow-reset]', '[data-escrow-save]',
    '[data-escrow-file]', '[data-escrow-slider]', '[data-escrow-close-review]',
    '[data-escrow-error]', '[data-escrow-trump]', '[data-escrow-turn]',
    '[data-escrow-table]', '[data-escrow-hands]', '[data-escrow-history]',
    '[data-escrow-claims]', '[data-escrow-wins]', '[data-escrow-scores]',
    '[data-escrow-review]', '[data-escrow-cursor]',
  ];
  for (const selector of selectors) {
    const el = new El();
    const attr = parseAttr(selector);
    if (attr.value === undefined) el.dataset[attr.name] = '';
    else el.dataset[attr.name] = attr.value;
    el.value = '';
    listeners.set(el, []);
    root.append(el);
  }
  return root;
}

const documentStub = {
  querySelector(selector) {
    if (selector === '[data-escrow]') return globalThis.__escrowRoot;
    return null;
  },
  createElement(tag) { const el = new El(tag); listeners.set(el, []); return el; },
};
const createdBlobs = [];
globalThis.document = documentStub;
globalThis.Blob = class { constructor(parts) { createdBlobs.push(parts); } };
globalThis.URL = { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} };

const root = makeRoot();
globalThis.__escrowRoot = root;
await import('../ui/escrow/escrow-app.js');

const set = (selector, value) => { queryOne(root, selector).value = value; };
const click = selector => queryOne(root, selector).click();

// 开局：填入验收一的牌（fillDefaults 已填默认承诺/截止，覆盖起手为完整 JSON）
const hands = [
  ['ember-1', 'leaf-1', 'wave-1', 'ember-5', 'ember-6', 'leaf-4'],
  ['ember-2', 'leaf-2', 'wave-2', 'leaf-5', 'wave-5', 'leaf-6'],
  ['ember-3', 'leaf-3', 'wave-6', 'ember-4', 'wave-3', 'wave-4'],
];
set('[data-hand="A"]', JSON.stringify(hands[0]));
set('[data-hand="B"]', JSON.stringify(hands[1]));
set('[data-hand="C"]', JSON.stringify(hands[2]));
click('[data-escrow-start]');
assert.equal(queryOne(root, '[data-escrow-error]').textContent, '');
assert.equal(queryOne(root, '[data-escrow-turn]').textContent.includes('第 1 墩'), true);

// 按六墩依次点牌：找到当前可点（未禁用）的对应牌按钮并点击
const tricks = [
  ['ember-1', 'ember-2', 'ember-3'],
  ['leaf-1', 'leaf-2', 'leaf-3'],
  ['wave-1', 'wave-2', 'wave-6'],
  ['ember-4', 'ember-5', 'leaf-5'],
  ['ember-6', 'wave-5', 'wave-3'],
  ['leaf-4', 'leaf-6', 'wave-4'],
];
function findCardButton(cardId) {
  const label = cardIdToLabel(cardId);
  return walk(queryOne(root, '[data-escrow-hands]'))
    .find(el => el.tag === 'button' && el.disabled === false && el.textContent.trim() === label);
}
function cardIdToLabel(id) {
  const [suit, rank] = id.split('-');
  return `${{ ember: '火', wave: '潮', leaf: '叶' }[suit]} ${rank}`;
}
for (const trick of tricks) {
  for (const cardId of trick) {
    const button = findCardButton(cardId);
    assert(button, `应能出 ${cardId}`);
    button.click();
    assert.equal(queryOne(root, '[data-escrow-error]').textContent, '');
  }
}
assert.equal(queryOne(root, '[data-escrow-turn]').textContent, '六墩已结约');
const scoreItems = queryOne(root, '[data-escrow-scores]').children.map(el => el.textContent);
assert(scoreItems.some(text => text.includes('A 席') && text.includes('-2 分')));
assert(scoreItems.some(text => text.includes('B 席') && text.includes('3 分')));
assert(scoreItems.some(text => text.includes('C 席') && text.includes('-3 分')));
// 寄存清单两项均显示已领回
const claimItems = queryOne(root, '[data-escrow-claims]').children;
assert.equal(claimItems.length, 2);
assert(claimItems.every(el => el.textContent.includes('领回')));

// 存回顾产生 Blob
click('[data-escrow-save]');
assert.equal(createdBlobs.length, 1);
const saved = JSON.parse(createdBlobs[0][0]);
assert.equal(saved.mode, 'escrow');
assert.equal(saved.tricks.length, 6);

// 非法起手被拒
set('[data-hand="A"]', '["ember-1"]');
click('[data-escrow-start]');
assert(queryOne(root, '[data-escrow-error]').textContent.includes('各六张'));

// 读回顾：模拟文件输入，重放并进截点回顾
const fileInput = queryOne(root, '[data-escrow-file]');
fileInput.files = [{ size: 1000, text: async () => JSON.stringify(saved) }];
await fileInput._listeners.change({ target: fileInput });
assert.equal(queryOne(root, '[data-escrow-review]').hidden, false);
const slider = queryOne(root, '[data-escrow-slider]');
assert.equal(Number(slider.max), 6);
// 拖到第 3 墩截点：验收一里潮六额度 6 足够，E1、E2 均由 C 领回
slider.value = 3;
slider._listeners.input({ target: slider });
const claimAtThree = queryOne(root, '[data-escrow-claims]').children.map(el => el.textContent);
assert(claimAtThree.every(text => text.includes('由第3墩 C 领回')));
// 拖回开局帧：没有任何墩记录
slider.value = 0;
slider._listeners.input({ target: slider });
assert.equal(queryOne(root, '[data-escrow-history]').children.length, 0);

// 验收三牌例：第 3 墩 C 只领第一墩，第 4 墩后重排为 A 领第一墩、C 领第二墩
const deckTwo = {
  hands: [
    ['ember-2', 'leaf-2', 'wave-1', 'ember-6', 'wave-3', 'leaf-1'],
    ['ember-3', 'leaf-3', 'wave-2', 'leaf-5', 'wave-6', 'wave-4'],
    ['ember-4', 'leaf-4', 'wave-5', 'ember-1', 'ember-5', 'leaf-6'],
  ],
  contracts: [[1, 1], [1, 1], [1, 1]],
  openingTrump: 'wave',
  deadlines: { ember: 6, wave: 6, leaf: 3 },
};
const tricksTwo = [
  ['ember-2', 'ember-3', 'ember-4'],
  ['leaf-2', 'leaf-3', 'leaf-4'],
  ['wave-1', 'wave-2', 'wave-5'],
  ['ember-1', 'ember-6', 'leaf-5'],
  ['wave-3', 'wave-6', 'ember-5'],
  ['leaf-6', 'leaf-1', 'wave-4'],
];
const fileTwo = queryOne(root, '[data-escrow-file]');
fileTwo.files = [{ size: 1000, text: async () => JSON.stringify({ version: 2, mode: 'escrow', spec: deckTwo, tricks: tricksTwo }) }];
await fileTwo._listeners.change({ target: fileTwo });
const sliderTwo = queryOne(root, '[data-escrow-slider]');
sliderTwo.value = 3;
sliderTwo._listeners.input({ target: sliderTwo });
const atThree = queryOne(root, '[data-escrow-claims]').children.map(el => el.textContent);
assert.equal(atThree.length, 2);
const claimedAtThree = atThree.filter(text => text.includes('由第'));
assert.equal(claimedAtThree.length, 1);
assert(claimedAtThree[0].includes('E1') && claimedAtThree[0].includes('C'));
assert(atThree.some(text => text.includes('E2') && text.includes('待领回')));
sliderTwo.value = 4;
sliderTwo._listeners.input({ target: sliderTwo });
const atFour = queryOne(root, '[data-escrow-claims]').children.map(el => el.textContent);
assert(atFour.some(text => text.includes('E1') && text.includes('A')));
assert(atFour.some(text => text.includes('E2') && text.includes('C')));
console.log('网页接线通过 · 开局/逐张点牌/结约 -2,3,-3/存读回顾/截点重放/截点重排');
