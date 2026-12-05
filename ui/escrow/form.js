import { validateHands, validatePledges, validateTrump, validateDeadlines } from '../../domain/escrow/table.js';
import { suits, suitNames } from '../../domain/suits.js';

// 文本框宽容解析：接受 JSON 数组，也接受空格、逗号、顿号分隔的牌名简写。
function parseCardLine(text) {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('每席起手牌不能为空');
  if (trimmed.startsWith('[')) {
    const value = JSON.parse(trimmed);
    if (!Array.isArray(value)) throw new Error('起手牌须是牌名数组');
    return value.map(String);
  }
  return trimmed.split(/[\s,，、;；]+/).filter(Boolean);
}

function parsePledgeLine(text, seat) {
  const values = text.trim().split(/[\s,，、\/]+/).filter(Boolean).map(Number);
  if (values.length !== 2 || values.some(n => !Number.isInteger(n))) {
    throw new Error(`${seat} 席承诺须是“上半 后半”两个整数`);
  }
  return values;
}

export function readEscrowForm(root) {
  const hands = validateHands(['A', 'B', 'C'].map(seat => parseCardLine(root.querySelector(`[data-hand="${seat}"]`).value)));
  const contracts = validatePledges(['A', 'B', 'C'].map(seat => parsePledgeLine(root.querySelector(`[data-pledge="${seat}"]`).value, seat)));
  const openingTrump = validateTrump(root.querySelector('[data-opening-trump]').value);
  const deadlines = {};
  for (const suit of suits) {
    const input = root.querySelector(`[data-deadline="${suit}"]`);
    if (input.value.trim() === '') continue;
    deadlines[suit] = Number(input.value);
  }
  return { hands, contracts, openingTrump, deadlines: validateDeadlines(deadlines) };
}

export const defaultEscrowForm = {
  hands: [
    ['ember-1', 'leaf-1', 'wave-1', 'ember-5', 'ember-6', 'leaf-4'],
    ['ember-2', 'leaf-2', 'wave-2', 'leaf-5', 'wave-5', 'leaf-6'],
    ['ember-3', 'leaf-3', 'wave-6', 'ember-4', 'wave-3', 'wave-4'],
  ],
  contracts: [[1, 1], [1, 1], [1, 1]],
  openingTrump: 'wave',
  deadlines: { ember: 6, wave: 6, leaf: 6 },
  suitNames,
};
