// 线下赛牌卡解析：同时接受中文「火二」与牌种编号 ember-2。
import { cardById } from '../deck.js';
import { suitNames } from '../suits.js';

const chineseSuits = { 火: 'ember', 潮: 'wave', 叶: 'leaf' };
const chineseDigits = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
const suitToChinese = Object.fromEntries(Object.entries(suitNames).map(([id, name]) => [id, name]));

export function parseCardId(text) {
  if (typeof text !== 'string') throw new Error('牌名须是文本');
  const trimmed = text.trim();
  const byId = /^(ember|wave|leaf)-([1-6])$/.exec(trimmed);
  if (byId) return `${byId[1]}-${Number(byId[2])}`;
  const byChinese = /^(火|潮|叶)([一二三四五六1-6])$/.exec(trimmed);
  if (byChinese) {
    const rank = chineseDigits[byChinese[2]] ?? Number(byChinese[2]);
    return `${chineseSuits[byChinese[1]]}-${rank}`;
  }
  throw new Error(`无法识别的牌：${text}`);
}

export function cardName(id) {
  const card = cardById.get(id);
  if (!card) throw new Error(`未知牌编号：${id}`);
  return `${suitToChinese[card.suit]}${chineseNameOf(card.rank)}`;
}

function chineseNameOf(rank) {
  return Object.keys(chineseDigits).find(key => chineseDigits[key] === rank) ?? String(rank);
}

export function assertKnownCard(id) {
  if (!cardById.has(id)) throw new Error(`未知牌编号：${id}`);
  return id;
}
