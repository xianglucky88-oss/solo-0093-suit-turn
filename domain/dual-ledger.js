// 双印记牌局简记的归一化、补记枚举与逐墩回顾。
//
// 规则要点：
// - 每张实体牌有牌面原色和点数；双印记牌另有一个不同花色的第二印记。
// - 一次出牌只报一个印记。漏报的颜色是待补变量，普通牌只有原色一个选择。
// - 每墩第一张的报色成为领色；后手若手中仍有能报领色的牌，就必须报领色。
// - 判墩使用“本次报出的花色”作为该牌的有效花色，点数仍照牌面；同点先出优先。
// - 普通牌赢墩后以其报色（即原色）换主；双印记牌赢墩后以本次未报的另一印记换主。
// - 所有补记组合都必须同时满足出牌席位、实体牌唯一、已记录报色和墩记赢家/新主色。

import { suits, suitNames } from './suits.js';
import { cardById } from './deck.js';
import { nextSeat, seatNames } from './turn.js';
import { scoreContracts } from './scoring.js';
import { rankScores } from './ranking.js';
import { botContract } from './bot-contract.js';

export const DUAL_LEDGER_KIND = 'dual-mark-ledger';
export const DUAL_LEDGER_VERSION = 2;
export const HALF_LENGTH = 3;

const CHINESE_SUIT = { 火: 'ember', 潮: 'wave', 叶: 'leaf' };
const CHINESE_DIGIT = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
const SUIT_ALIAS = {
  ember: 'ember', embers: 'ember', fire: 'ember', flaming: 'ember',
  wave: 'wave', waves: 'wave', tide: 'wave', water: 'wave',
  leaf: 'leaf', leaves: 'leaf', foliage: 'leaf',
};
const SEAT_ALIAS = {
  a: 0, 甲: 0, player: 0, '你': 0, '你席': 0, 玩家: 0, 玩家席: 0,
  b: 1, 乙: 1, north: 1, '北': 1, '北席': 1,
  c: 2, 丙: 2, south: 2, '南': 2, '南席': 2,
};

export class DualLedgerError extends Error {
  constructor(message, position = null) {
    super(message);
    this.name = 'DualLedgerError';
    this.position = position;
  }
}

export function normalizeSuit(value, context = '花色') {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < suits.length) {
    return suits[value];
  }
  const text = String(value).trim();
  if (suits.includes(text)) return text;
  const lower = text.toLowerCase();
  if (SUIT_ALIAS[lower]) return SUIT_ALIAS[lower];
  // 兼容“火色”“潮花色”以及单独的中文花色字。
  const chinese = CHINESE_SUIT[text[0]];
  if (chinese && text.length <= 3) return chinese;
  throw new DualLedgerError(`${context}无法识别：${value}`);
}

export function normalizeSeat(value, context = '席位') {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 3) return value;
  const text = String(value).trim();
  if (/^[0-2]$/.test(text)) return Number(text);
  const lower = text.toLowerCase();
  if (Object.hasOwn(SEAT_ALIAS, lower)) return SEAT_ALIAS[lower];
  if (Object.hasOwn(SEAT_ALIAS, text)) return SEAT_ALIAS[text];
  if (text.includes('你') || text.includes('玩家')) return 0;
  if (text.includes('北')) return 1;
  if (text.includes('南')) return 2;
  throw new DualLedgerError(`${context}须是玩家/北席/南席、A/B/C 或 0/1/2：${value}`);
}

function normalizeRank(value, context = '点数') {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 6) return value;
  const text = String(value ?? '').trim();
  if (/^[1-6]$/.test(text)) return Number(text);
  if (CHINESE_DIGIT[text]) return CHINESE_DIGIT[text];
  const match = /^([一二三四五六1-6])$/.exec(text);
  if (match) return CHINESE_DIGIT[match[1]] ?? Number(match[1]);
  throw new DualLedgerError(`${context}须是 1 至 6：${value}`);
}

function parseCardText(text) {
  const raw = String(text).trim();
  let match = /^(ember|wave|leaf)[-_ ]?([1-6])$/i.exec(raw);
  if (match) {
    const suit = SUIT_ALIAS[match[1].toLowerCase()] ?? match[1].toLowerCase();
    const rank = Number(match[2]);
    return { id: `${suit}-${rank}`, suit, rank };
  }
  match = /^([火潮叶])[-_· ]?([一二三四五六1-6])$/.exec(raw);
  if (match) {
    const suit = CHINESE_SUIT[match[1]];
    const rank = CHINESE_DIGIT[match[2]] ?? Number(match[2]);
    return { id: `${suit}-${rank}`, suit, rank };
  }
  if (cardById.has(raw)) {
    const card = cardById.get(raw);
    return { id: card.id, suit: card.suit, rank: card.rank };
  }
  return null;
}

function makeCard(id, suit, rank, secondSuit = null) {
  if (!suits.includes(suit)) throw new DualLedgerError(`牌的原色非法：${suit}`);
  if (!Number.isInteger(rank) || rank < 1 || rank > 6) {
    throw new DualLedgerError(`牌 ${id} 的点数须是 1 至 6`);
  }
  if (secondSuit && secondSuit === suit) {
    throw new DualLedgerError(`双印记牌 ${id} 的第二印记必须是另一个花色`);
  }
  const marks = secondSuit ? [suit, secondSuit] : [suit];
  return Object.freeze({ id, suit, rank, secondSuit: secondSuit ?? null, marks: Object.freeze(marks) });
}

export function normalizeCardRef(raw, context = '实体牌') {
  if (raw === null || raw === undefined || raw === '') {
    throw new DualLedgerError(`${context}缺失`);
  }
  if (typeof raw === 'object') {
    const idRaw = raw.id ?? raw.cardId ?? raw.card_id ?? raw.name ?? raw.value;
    const parsedId = typeof idRaw === 'string' || typeof idRaw === 'number'
      ? parseCardText(String(idRaw))
      : null;
    const known = parsedId?.id ? cardById.get(parsedId.id) : null;
    const id = parsedId?.id ?? (typeof idRaw === 'string' ? idRaw.trim() : null);
    const baseSuit = normalizeSuit(
      raw.baseSuit ?? raw.originalSuit ?? raw.faceSuit ?? raw.primarySuit ?? known?.suit ?? parsedId?.suit ?? raw.suit,
      `${context}原色`,
    );
    const rank = normalizeRank(
      raw.rank ?? raw.point ?? raw.ranking ?? known?.rank ?? parsedId?.rank,
      `${context}点数`,
    );
    const secondSuit = normalizeSuit(
      raw.secondSuit ?? raw.second ?? raw.extraSuit ?? raw.markSuit ?? raw.dualSuit ?? raw.secondMark ?? raw.imprint,
      `${context}第二印记`,
    );
    if (!id) throw new DualLedgerError(`${context}缺少牌编号`);
    return makeCard(id, baseSuit, rank, secondSuit);
  }
  const parsed = parseCardText(raw);
  if (!parsed) throw new DualLedgerError(`无法识别的实体牌：${String(raw)}`);
  return makeCard(parsed.id, parsed.suit, parsed.rank);
}

function asArray(value) {
  return Array.isArray(value) ? value : null;
}

function normalizeHandSource(raw) {
  const source = raw.hands ?? raw.startingHands ?? raw.initialHands ?? raw.seatHands ?? raw.deal ?? raw.handsBySeat;
  if (Array.isArray(source)) return source;
  if (source && typeof source === 'object') {
    const byNumeric = [source[0], source[1], source[2]];
    if (byNumeric.some(Array.isArray)) return byNumeric;
    const byLetter = [source.A ?? source.a, source.B ?? source.b, source.C ?? source.c];
    if (byLetter.some(Array.isArray)) return byLetter;
    const byChinese = [source['你'] ?? source.player, source['北席'] ?? source.north, source['南席'] ?? source.south];
    if (byChinese.some(Array.isArray)) return byChinese;
  }
  throw new DualLedgerError('简记须包含三席各六张完整起手牌（hands）');
}

function collectMarkOverrides(raw) {
  const map = new Map();
  const sources = [raw.marks, raw.dualMarks, raw.secondMarks, raw.imprints, raw.markMap, raw.secondImprints];
  for (const source of sources) {
    if (!source) continue;
    if (Array.isArray(source)) {
      for (const entry of source) {
        if (Array.isArray(entry) && entry.length >= 2) {
          const card = normalizeCardRef(entry[0], '第二印记对应牌');
          map.set(card.id, normalizeSuit(entry[1], '第二印记'));
          continue;
        }
        if (!entry || typeof entry !== 'object') continue;
        const cardRef = entry.card ?? entry.cardId ?? entry.id ?? entry.name ?? entry.cardRef;
        const suitValue = entry.secondSuit ?? entry.second ?? entry.mark ?? entry.suit ?? entry.color ?? entry.imprint;
        if (cardRef == null || suitValue == null) continue;
        const card = normalizeCardRef(cardRef, '第二印记对应牌');
        map.set(card.id, normalizeSuit(suitValue, '第二印记'));
      }
    } else if (typeof source === 'object') {
      for (const [key, value] of Object.entries(source)) {
        const card = normalizeCardRef(key, '第二印记对应牌');
        const suitValue = value && typeof value === 'object'
          ? (value.secondSuit ?? value.suit ?? value.mark ?? value.color)
          : value;
        map.set(card.id, normalizeSuit(suitValue, '第二印记'));
      }
    }
  }
  return map;
}

function isGoalPair(value) {
  return Array.isArray(value) && value.length === 2 &&
    value.every(n => Number.isInteger(n) && n >= 0 && n <= HALF_LENGTH);
}

function normalizeGoal(value, seatLabel) {
  if (!Number.isInteger(value) || value < 0 || value > HALF_LENGTH) {
    throw new DualLedgerError(`${seatLabel}的前后半承诺须是 0 至 3 的整数`);
  }
  return value;
}

function normalizeContracts(raw, hands) {
  const explicit = raw.contracts ?? raw.pledges ?? raw.commitments ?? raw.promises ?? raw.targetsBySeat;
  const contracts = [null, null, null];

  if (isGoalPair(explicit)) {
    contracts[0] = [...explicit];
  } else if (Array.isArray(explicit) && explicit.length === 3 && explicit.every(isGoalPair)) {
    return explicit.map(pair => [...pair]);
  } else if (explicit && typeof explicit === 'object') {
    const keys = [
      [0, '0', 0, 'A', 'a', '你', 'player'],
      [1, '1', 1, 'B', 'b', '北席', 'north'],
      [2, '2', 2, 'C', 'c', '南席', 'south'],
    ];
    let found = 0;
    for (const [seat, ...aliases] of keys) {
      const pair = aliases.map(key => explicit[key]).find(isGoalPair);
      if (pair) { contracts[seat] = [...pair]; found += 1; }
    }
    if (found === 3) return contracts;
  }

  const playerGoals = raw.goals ?? raw.playerGoals ?? raw.commitment ?? raw.promise ?? raw.contract ?? raw.targets;
  if (isGoalPair(playerGoals)) contracts[0] = [...playerGoals];

  if (Array.isArray(raw.firstHalf) && Array.isArray(raw.secondHalf) &&
      raw.firstHalf.length === 3 && raw.secondHalf.length === 3) {
    for (let seat = 0; seat < 3; seat += 1) {
      contracts[seat] = [
        normalizeGoal(raw.firstHalf[seat], seatNames[seat]),
        normalizeGoal(raw.secondHalf[seat], seatNames[seat]),
      ];
    }
    return contracts;
  }

  // 与原线上赛一致：未单独记录的电脑契约由其起手牌按既有规则生成。
  return contracts.map((pair, seat) => pair ?? botContract(hands[seat].map(card => card.id)));
}

function extractReportsAlignment(raw, playCount) {
  const source = raw.reports ?? raw.reportColors ?? raw.declarations ?? raw.reportedSuits ?? raw.colors;
  if (!Array.isArray(source)) return [];
  return source.slice(0, playCount).map(value => {
    if (value && typeof value === 'object') {
      return value.report ?? value.reportedSuit ?? value.suit ?? value.color ?? value.declaredSuit ?? null;
    }
    return value;
  });
}

function normalizePlays(raw, reportAlignment) {
  const source = raw.plays ?? raw.playSequence ?? raw.sequence ?? raw.moves ?? raw.cards ?? raw.order;
  if (!Array.isArray(source)) throw new DualLedgerError('简记须包含按顺序打出的实体牌（plays）');

  return source.map((entry, index) => {
    let cardRef;
    let reportRaw;
    let seatRaw;

    if (typeof entry === 'string' || typeof entry === 'number') {
      cardRef = entry;
    } else if (Array.isArray(entry)) {
      cardRef = entry[0];
      reportRaw = entry[1];
      seatRaw = entry[2];
    } else if (entry && typeof entry === 'object') {
      const nestedCard = entry.card && typeof entry.card === 'object' ? entry.card : null;
      cardRef = entry.card ?? entry.cardId ?? entry.card_id ?? entry.id ?? entry.cardRef ?? nestedCard;
      reportRaw = entry.report
        ?? entry.reportedSuit
        ?? entry.reportColor
        ?? entry.declaredSuit
        ?? entry.effectiveSuit
        ?? entry.playedSuit
        ?? entry.color
        ?? entry.suit;
      seatRaw = entry.seat ?? entry.seatId ?? entry.seatName ?? entry.playerSeat;
      // 若卡片对象自身带了第二个印记字段，normalizeCardRef 会读取；若 entry.suit 是报色，
      // 上面已优先把它作为 report，卡片对象仍按其编号还原牌面原色。
    } else {
      throw new DualLedgerError(`第 ${index + 1} 条出牌无法识别`);
    }

    const aligned = reportAlignment[index];
    if (aligned !== undefined && aligned !== null && aligned !== '') {
      reportRaw = aligned;
    }

    const card = normalizeCardRef(cardRef, `第 ${index + 1} 张实体牌`);
    const missing = reportRaw === undefined || reportRaw === null || reportRaw === '';
    const report = missing ? null : normalizeSuit(reportRaw, `第 ${index + 1} 张牌的报色`);
    const seat = seatRaw === undefined || seatRaw === null || seatRaw === '' ? null : normalizeSeat(seatRaw, `第 ${index + 1} 张牌的席位`);
    return { index, card, report, missing, seat };
  });
}

function normalizeAnnotations(raw) {
  const notes = Array.from({ length: 6 }, () => ({ winner: null, nextTrump: null, currentTrump: null, source: null }));
  const arrays = [
    raw.tricks, raw.results, raw.outcomes, raw.trickResults,
    raw.trickNotes, raw.notes, raw.records, raw.winnerNotes,
  ];

  const consumeEntry = (item, order, defaultIndex) => {
    if (item === null || item === undefined) return;
    if (Array.isArray(item)) {
      // 允许 [winner, nextTrump] 或 [winner, nextTrump, trump]。
      const idx = Number.isInteger(defaultIndex) ? defaultIndex : order;
      if (idx >= 0 && idx < 6) {
        if (item[0] !== undefined) notes[idx].winner = normalizeSeat(item[0], `第 ${idx + 1} 墩赢家`);
        if (item[1] !== undefined) notes[idx].nextTrump = normalizeSuit(item[1], `第 ${idx + 1} 墩新主色`);
      }
      return;
    }
    if (typeof item !== 'object') return;
    const explicitIndex = item.trickIndex ?? item.index ?? item.trick ?? item.trickNo ?? item.no;
    const idx = Number.isInteger(explicitIndex) ? explicitIndex : order;
    if (!Number.isInteger(idx) || idx < 0 || idx >= 6) {
      throw new DualLedgerError(`墩记位置须在 1 至 6 墩之间：${String(explicitIndex)}`);
    }
    const winnerRaw = item.winner ?? item.winnerSeat ?? item.winnerSeatId ?? item.winnerSeatName ?? item.winnerName;
    const nextRaw = item.nextTrump ?? item.newTrump ?? item.nextMainSuit ?? item.afterTrump ?? item.trumpAfter ?? item.followingTrump ?? item.nextSuit;
    const currentRaw = item.trump ?? item.mainTrump ?? item.currentTrump ?? item.trumpAtStart;
    if (winnerRaw !== undefined && winnerRaw !== null && winnerRaw !== '') {
      notes[idx].winner = normalizeSeat(winnerRaw, `第 ${idx + 1} 墩赢家`);
    }
    if (nextRaw !== undefined && nextRaw !== null && nextRaw !== '') {
      notes[idx].nextTrump = normalizeSuit(nextRaw, `第 ${idx + 1} 墩新主色`);
    }
    if (currentRaw !== undefined && currentRaw !== null && currentRaw !== '') {
      notes[idx].currentTrump = normalizeSuit(currentRaw, `第 ${idx + 1} 墩开局主色`);
    }
    notes[idx].source = item;
  };

  for (const source of arrays) {
    if (!Array.isArray(source)) continue;
    source.forEach((item, order) => consumeEntry(item, order, order));
  }

  const winnerArrays = [raw.winners, raw.winnerByTrick, raw.winnerSeats];
  for (const source of winnerArrays) {
    if (Array.isArray(source)) source.forEach((value, i) => {
      if (value != null && i < 6) notes[i].winner = normalizeSeat(value, `第 ${i + 1} 墩赢家`);
    });
  }
  const trumpArrays = [raw.nextTrumps, raw.newTrumps, raw.nextTrumpByTrick, raw.trumpsAfter];
  for (const source of trumpArrays) {
    if (Array.isArray(source)) source.forEach((value, i) => {
      if (value != null && i < 6) notes[i].nextTrump = normalizeSuit(value, `第 ${i + 1} 墩新主色`);
    });
  }
  return notes;
}

export function normalizeDualLedger(input) {
  if (!input || typeof input !== 'object') throw new DualLedgerError('双印记简记须是 JSON 对象');
  if (typeof input.text === 'string') {
    try {
      input = JSON.parse(input.text);
    } catch (error) {
      throw new DualLedgerError('双印记简记不是合法 JSON');
    }
  }

  const openingTrump = normalizeSuit(
    input.openingTrump ?? input.initialTrump ?? input.openingSuit ?? input.startTrump ?? input.firstTrump ?? input.trump,
    '开局主色',
  );
  if (!openingTrump) throw new DualLedgerError('简记缺少开局主色');

  const handsRaw = normalizeHandSource(input);
  const hands = handsRaw.map((hand, seat) => {
    if (!Array.isArray(hand) || hand.length !== HALF_LENGTH * 2) {
      throw new DualLedgerError(`${seatNames[seat]}的起手牌须为六张`);
    }
    return hand.map((ref, slot) => normalizeCardRef(ref, `${seatNames[seat]}第 ${slot + 1} 张起手牌`));
  });

  const ownerByCard = new Map();
  for (const [seat, hand] of hands.entries()) {
    for (const card of hand) {
      if (ownerByCard.has(card.id)) {
        throw new DualLedgerError(`实体牌 ${cardLabelOf(card)} 在三席起手牌中重复出现`);
      }
      ownerByCard.set(card.id, seat);
    }
  }
  if (ownerByCard.size !== 18) {
    throw new DualLedgerError('三席起手牌合起来须有 18 张互不相同的实体牌');
  }

  const markOverrides = collectMarkOverrides(input);
  for (const [cardId, secondSuit] of markOverrides) {
    if (!ownerByCard.has(cardId)) {
      throw new DualLedgerError(`第二印记对应牌 ${cardId} 不在三席起手牌中`);
    }
  }
  const markedHands = hands.map(hand => hand.map(card => {
    const override = markOverrides.get(card.id);
    if (!override) return card;
    if (card.secondSuit && card.secondSuit !== override) {
      throw new DualLedgerError(`牌 ${card.id} 的第二印记在牌面与印记表中不一致`);
    }
    return makeCard(card.id, card.suit, card.rank, override);
  }));

  const reportAlignment = extractReportsAlignment(input, input.plays?.length ?? input.playSequence?.length ?? input.sequence?.length ?? 0);
  const plays = normalizePlays(input, reportAlignment);
  const cardViewById = new Map(markedHands.flat().map(card => [card.id, card]));
  for (const play of plays) {
    // 出牌条目通常只写实体牌编号；第二印记以已记全的起手牌/印记表为准。
    const handCard = cardViewById.get(play.card.id);
    if (handCard) {
      if (!handCard.secondSuit && play.card.secondSuit) {
        play.card = makeCard(play.card.id, handCard.suit, handCard.rank, play.card.secondSuit);
      } else {
        play.card = handCard;
      }
    } else if (markOverrides.has(play.card.id)) {
      play.card = makeCard(play.card.id, play.card.suit, play.card.rank, markOverrides.get(play.card.id));
    }
  }
  const notes = normalizeAnnotations(input);
  const contracts = normalizeContracts(input, markedHands);

  return {
    kind: DUAL_LEDGER_KIND,
    version: DUAL_LEDGER_VERSION,
    openingTrump,
    hands: markedHands,
    ownerByCard,
    plays,
    notes,
    contracts,
  };
}

export function isDualLedgerRecord(value) {
  if (!value || typeof value !== 'object') return false;
  const kind = String(value.kind ?? value.type ?? '').toLowerCase();
  if (kind.includes('dual') || kind.includes('double') || kind.includes('mark') || kind.includes('印记')) return true;
  if (value.version === DUAL_LEDGER_VERSION && (Array.isArray(value.plays) || Array.isArray(value.moves))) return true;
  return Boolean(
    value.dualMarks || value.secondMarks || value.imprints || value.marks ||
    (Array.isArray(value.hands) && (Array.isArray(value.plays) || Array.isArray(value.playSequence))),
  );
}

export function suitLabel(suit) {
  return suitNames[suit] ?? suit;
}

export function cardLabelOf(card) {
  if (!card) return '未知牌';
  const base = `${suitLabel(card.suit)}${card.rank}`;
  return card.secondSuit ? `${base}（双印：${suitLabel(card.secondSuit)}）` : base;
}

function choiceLabels(choices) {
  return choices.map(suit => suitLabel(suit));
}

function cardPowerForPlay(play, leadSuit, trump) {
  const suit = play.report;
  const rank = play.card.rank;
  if (suit === trump) return 12 + rank;
  if (suit === leadSuit) return 6 + rank;
  return rank;
}

function winningPlayInTrick(trick, trump) {
  const leadSuit = trick[0].report;
  // 严格大于：同点时保留墩内先出者，即先出优先。
  return trick.reduce((best, play) =>
    cardPowerForPlay(play, leadSuit, trump) > cardPowerForPlay(best, leadSuit, trump) ? play : best);
}

function otherImprint(card, reportedSuit) {
  const other = card.marks.find(suit => suit !== reportedSuit);
  if (!other) throw new DualLedgerError(`双印记牌 ${card.id} 没有未报的另一印记`);
  return other;
}

function initialState(record) {
  return {
    seat: 0, // 首墩仍由玩家（第 0 席）领出。
    trick: [],
    trump: record.openingTrump,
    history: [],
    wins: [[0, 0], [0, 0], [0, 0]],
    reports: [],
    seats: [],
  };
}

function positionAt(record, index, stage = 'play', extra = {}) {
  const play = record.plays[index];
  const trickIndex = Math.floor(index / 3);
  return {
    stage,
    index,
    playNumber: index + 1,
    trickIndex,
    trickNumber: trickIndex + 1,
    slot: index % 3,
    seat: play ? record.ownerByCard.get(play.card.id) ?? null : null,
    cardId: play?.card.id ?? null,
    cardLabel: play ? cardLabelOf(play.card) : null,
    ...extra,
  };
}

function failTransition(code, message, record, index, extra = {}) {
  return {
    ok: false,
    error: {
      code,
      message,
      position: positionAt(record, index, extra.stage ?? 'play', extra.position ?? {}),
    },
  };
}

function stepState(record, state, index, report) {
  const play = record.plays[index];
  if (play.seat !== null && play.seat !== state.seat) {
    return failTransition('seat-order',
      `第 ${index + 1} 张牌应轮到 ${seatNames[state.seat]} 席，但简记记为 ${seatNames[play.seat]} 席`,
      record, index);
  }

  const ownerSeat = record.ownerByCard.get(play.card.id);
  if (ownerSeat !== state.seat) {
    return failTransition('card-not-at-seat',
      `${cardLabelOf(play.card)} 属于 ${seatNames[ownerSeat ?? 0]} 席起手牌，却应由 ${seatNames[state.seat]} 席在此时打出`,
      record, index);
  }

  const trickPlay = {
    index,
    seat: state.seat,
    card: play.card,
    report,
    reportSource: play.missing ? 'inferred' : 'recorded',
  };
  const trick = [...state.trick, trickPlay];
  const reports = [...state.reports, report];
  const seats = [...state.seats, state.seat];

  if (trick.length < 3) {
    return {
      ok: true,
      state: { ...state, seat: nextSeat(state.seat), trick, reports, seats },
    };
  }

  const winnerPlay = winningPlayInTrick(trick, state.trump);
  const winnerSeat = winnerPlay.seat;
  const trickIndex = state.history.length;
  const leadSuit = trick[0].report;
  const winningCard = winnerPlay.card;
  const nextTrump = winningCard.secondSuit
    ? otherImprint(winningCard, winnerPlay.report)
    : winnerPlay.report;

  const note = record.notes[trickIndex] ?? null;
  if (note?.currentTrump != null && note.currentTrump !== state.trump) {
    return failTransition('trump-mismatch',
      `第 ${trickIndex + 1} 墩记录的开局主色为 ${suitLabel(note.currentTrump)}，实际为 ${suitLabel(state.trump)}`,
      record, index, {
        stage: 'trick-record',
        annotation: 'trump',
        expected: note.currentTrump,
        actual: state.trump,
      });
  }
  if (note?.winner != null && note.winner !== winnerSeat) {
    return failTransition('winner-mismatch',
      `第 ${trickIndex + 1} 墩记下的赢家是 ${seatNames[note.winner]}，按本次报色判墩应为 ${seatNames[winnerSeat]}`,
      record, index, {
        stage: 'trick-record',
        annotation: 'winner',
        expected: note.winner,
        actual: winnerSeat,
      });
  }
  if (note?.nextTrump != null && note.nextTrump !== nextTrump) {
    return failTransition('next-trump-mismatch',
      `第 ${trickIndex + 1} 墩记下的新主色为 ${suitLabel(note.nextTrump)}，按赢家牌的未报印记应为 ${suitLabel(nextTrump)}`,
      record, index, {
        stage: 'trick-record',
        annotation: 'nextTrump',
        expected: note.nextTrump,
        actual: nextTrump,
      });
  }

  const half = trickIndex < HALF_LENGTH ? 0 : 1;
  const wins = state.wins.map((counts, seat) =>
    seat === winnerSeat ? counts.map((n, h) => n + Number(h === half)) : counts);
  const summary = {
    index: trickIndex,
    half,
    trump: state.trump,
    leadSuit,
    leaderSeat: trick[0].seat,
    cards: trick,
    winner: winnerSeat,
    nextTrump,
  };

  return {
    ok: true,
    state: {
      ...state,
      trick: [],
      seat: winnerSeat,
      trump: nextTrump,
      history: [...state.history, summary],
      wins,
      reports,
      seats,
    },
  };
}

function candidateReports(play) {
  if (!play.missing) {
    if (!play.card.marks.includes(play.report)) {
      throw new DualLedgerError(`第 ${play.index + 1} 张牌记录的报色 ${suitLabel(play.report)} 不是 ${cardLabelOf(play.card)} 的印记`);
    }
    return [play.report];
  }
  return [...play.card.marks];
}

function followFailure(record, state, play, report) {
  if (state.trick.length === 0) return null;
  const lead = state.trick[0].report;
  if (report === lead) return null;
  const playedBefore = new Set(record.plays.slice(0, play.index).map(item => item.card.id));
  const remaining = record.hands[state.seat].filter(card => !playedBefore.has(card.id));
  const canReportLead = remaining.some(card => card.marks.includes(lead));
  if (!canReportLead) return null;
  return failTransition('must-follow-reported-lead',
    `第 ${play.index + 1} 张位于第 ${Math.floor(play.index / 3) + 1} 墩后手；${seatNames[state.seat]} 手中仍有可报领色「${suitLabel(lead)}」的牌，必须报该领色，不能改报「${suitLabel(report)}」`,
    record, play.index);
}

function enumerateCompletions(record) {
  let states = [initialState(record)];
  const seenCardIds = new Set();
  const allFailures = [];

  for (let i = 0; i < record.plays.length; i += 1) {
    const play = record.plays[i];
    if (seenCardIds.has(play.card.id)) {
      return {
        states: [],
        failure: failTransition('duplicate-card',
          `实体牌 ${cardLabelOf(play.card)} 已在第 ${i} 张之前打出，同一张实体牌只能用一次`,
          record, i).error,
      };
    }

    const nextStates = [];
    const failures = [];
    let candidateError = null;
    let candidates;
    try {
      candidates = candidateReports(play);
    } catch (error) {
      candidateError = failTransition('recorded-report-not-mark', error.message, record, i);
      failures.push(candidateError.error);
    }

    if (candidates) {
      for (const state of states) {
        for (const report of candidates) {
          const follow = followFailure(record, state, play, report);
          if (follow) {
            failures.push(follow.error);
            continue;
          }
          const result = stepState(record, state, i, report);
          if (result.ok) nextStates.push(result.state);
          else failures.push(result.error);
        }
      }
    }

    if (nextStates.length === 0) {
      return { states: [], failure: chooseFailure(failures, i), failures };
    }
    states = nextStates;
    seenCardIds.add(play.card.id);
  }

  return { states, failure: null, failures: allFailures };
}

function chooseFailure(failures, index) {
  if (!failures.length) {
    return {
      code: 'no-legal-transition',
      message: `第 ${index + 1} 张出牌没有任何合法补记路径`,
      position: positionAt(null, index),
    };
  }
  const priority = [
    'recorded-report-not-mark',
    'duplicate-card',
    'seat-order',
    'card-not-at-seat',
    'must-follow-reported-lead',
    'trump-mismatch',
    'winner-mismatch',
    'next-trump-mismatch',
  ];
  return [...failures].sort((a, b) => {
    const pa = priority.indexOf(a.code);
    const pb = priority.indexOf(b.code);
    return (pa === -1 ? priority.length : pa) - (pb === -1 ? priority.length : pb);
  })[0];
}

function serializePlay(play) {
  return {
    index: play.index,
    seat: play.seat,
    card: {
      id: play.card.id,
      suit: play.card.suit,
      rank: play.card.rank,
      secondSuit: play.card.secondSuit,
      marks: [...play.card.marks],
      label: cardLabelOf(play.card),
    },
    report: play.report,
    reportedSuit: play.report,
    reportLabel: suitLabel(play.report),
    reportedSecondMark: Boolean(play.card.secondSuit && play.report === play.card.secondSuit),
    reportSource: recordPlaySource(play),
  };
}

function recordPlaySource(play) {
  // 这里的 play 可能来自归一化记录或重放帧；两者都带 missing。
  if (play.reportSource) return play.reportSource;
  return play.missing ? 'inferred' : 'recorded';
}

function serializeTrick(trick) {
  return {
    index: trick.index,
    half: trick.half,
    trump: trick.trump,
    trumpLabel: suitLabel(trick.trump),
    leadSuit: trick.leadSuit,
    leadLabel: suitLabel(trick.leadSuit),
    leaderSeat: trick.leaderSeat,
    cards: trick.cards.map(serializePlay),
    winner: trick.winner,
    winnerName: seatNames[trick.winner],
    nextTrump: trick.nextTrump,
    nextTrumpLabel: suitLabel(trick.nextTrump),
  };
}

function buildFrame(record, state, stepIndex) {
  const finalComplete = state.history.length === HALF_LENGTH * 2 && state.trick.length === 0;
  const playedSeatCounts = [0, 0, 0];
  for (const played of record.plays.slice(0, stepIndex)) {
    const seat = record.ownerByCard.get(played.card.id);
    if (Number.isInteger(seat)) playedSeatCounts[seat] += 1;
  }
  let scores = null;
  let rankings = null;
  if (finalComplete) {
    scores = scoreContracts(record.contracts, state.wins);
    rankings = rankScores(scores);
  }
  return {
    step: stepIndex,
    playIndex: stepIndex === 0 ? null : stepIndex - 1,
    play: stepIndex === 0 ? null : serializePlay({
      ...record.plays[stepIndex - 1],
      report: state.reports[stepIndex - 1],
    }),
    trump: state.trump,
    trumpLabel: suitLabel(state.trump),
    seat: state.seat,
    seatName: seatNames[state.seat],
    remainingSizes: playedSeatCounts.map(count => HALF_LENGTH * 2 - count),
    trick: state.trick.map(serializePlay),
    history: state.history.map(serializeTrick),
    wins: state.wins.map(counts => [...counts]),
    contracts: record.contracts.map(pair => [...pair]),
    complete: finalComplete,
    scores,
    rankings,
  };
}

export function replayDualCompletion(record, reports) {
  let state = initialState(record);
  const frames = [buildFrame(record, state, 0)];
  for (let i = 0; i < record.plays.length; i += 1) {
    const result = stepState(record, state, i, reports[i]);
    if (!result.ok) {
      throw new DualLedgerError(result.error.message, result.error.position);
    }
    state = result.state;
    frames.push(buildFrame(record, state, i + 1));
  }
  return frames;
}

function collectAmbiguity(record, states) {
  const possibleByIndex = new Map();
  for (const play of record.plays) {
    if (play.missing) possibleByIndex.set(play.index, new Set());
  }
  for (const state of states) {
    record.plays.forEach((play, i) => {
      if (play.missing) possibleByIndex.get(play.index)?.add(state.reports[i]);
    });
  }

  for (const play of record.plays) {
    if (!play.missing || !play.card.secondSuit) continue;
    const choicesSet = possibleByIndex.get(play.index);
    if (choicesSet && choicesSet.size > 1) {
      const choices = play.card.marks.filter(suit => choicesSet.has(suit));
      const representative = states.find(state => state.seats[play.index] != null) ?? states[0];
      return {
        playIndex: play.index,
        playNumber: play.index + 1,
        trickIndex: Math.floor(play.index / 3),
        trickNumber: Math.floor(play.index / 3) + 1,
        slot: play.index % 3,
        slotLabel: ['领出', '第二家', '第三家'][play.index % 3],
        seat: representative.seats[play.index] ?? record.ownerByCard.get(play.card.id) ?? 0,
        seatName: seatNames[representative.seats[play.index] ?? record.ownerByCard.get(play.card.id) ?? 0],
        cardId: play.card.id,
        cardLabel: cardLabelOf(play.card),
        choices,
        choiceLabels: choiceLabels(choices),
        possibleCount: choicesSet.size,
        solutionCount: states.length,
      };
    }
  }
  // 理论上 states>1 时一定能找到；兜底返回第一个有差异的漏报。
  for (const [index, set] of possibleByIndex) {
    if (set.size > 1) {
      const play = record.plays[index];
      return {
        playIndex: index, playNumber: index + 1,
        trickIndex: Math.floor(index / 3), trickNumber: Math.floor(index / 3) + 1,
        slot: index % 3, slotLabel: ['领出', '第二家', '第三家'][index % 3],
        seat: record.ownerByCard.get(play.card.id) ?? 0,
        seatName: seatNames[record.ownerByCard.get(play.card.id) ?? 0],
        cardId: play.card.id, cardLabel: cardLabelOf(play.card),
        choices: [...set], choiceLabels: choiceLabels([...set]),
        possibleCount: set.size, solutionCount: states.length,
      };
    }
  }
  return null;
}

function uniqueSummary(record, state, frames) {
  const filled = record.plays.filter(play => play.missing).length;
  const inferredDual = record.plays.filter(play => play.missing && play.card.secondSuit).length;
  const completedTricks = state.history.length;
  if (state.history.length === 6) {
    const scores = frames.at(-1).scores;
    return `唯一合法补记：补出 ${filled} 个漏报色（其中双印记报色 ${inferredDual} 个）；六墩全部可解释，三席得分 ${scores.join(' / ')}。`;
  }
  return `唯一合法补记：给定的 ${record.plays.length} 张出牌（已闭 ${completedTricks} 墩）可逐步重播；补出 ${filled} 个漏报色（其中双印记报色 ${inferredDual} 个）。记录中途停记，未完成六墩，暂不结算总分。`;
}

export function resolveDualLedger(input) {
  let record;
  try {
    record = normalizeDualLedger(input);
  } catch (error) {
    if (error instanceof DualLedgerError) {
      const position = error.position ?? {
        stage: 'setup', index: -1, playNumber: 0, trickIndex: -1, trickNumber: 0, slot: null,
        seat: null, cardId: null, cardLabel: null,
      };
      return {
        status: 'impossible',
        kind: DUAL_LEDGER_KIND,
        record: null,
        completion: null,
        frames: [],
        ambiguity: null,
        firstError: { code: 'invalid-record', message: error.message, position },
        error: { code: 'invalid-record', message: error.message, position },
        position,
        summary: `简记在开局设置处已无法解释：${error.message}`,
      };
    }
    throw error;
  }

  const search = enumerateCompletions(record);
  if (search.states.length === 0) {
    const error = search.failure?.error ?? search.failure ?? chooseFailure([], record.plays.length);
    return {
      status: 'impossible',
      kind: DUAL_LEDGER_KIND,
      record: publicRecord(record),
      completion: null,
      frames: [],
      ambiguity: null,
      firstError: error,
      error,
      position: error.position,
      summary: `第一次无法把简记解释成合法牌局：第 ${error.position.playNumber} 张出牌附近（第 ${error.position.trickNumber} 墩）——${error.message}`,
    };
  }

  if (search.states.length > 1) {
    const ambiguity = collectAmbiguity(record, search.states);
    return {
      status: 'ambiguous',
      kind: DUAL_LEDGER_KIND,
      record: publicRecord(record),
      completion: null,
      frames: [],
      ambiguity,
      ambiguous: ambiguity,
      earliestUncertainReport: ambiguity,
      solutionCount: search.states.length,
      firstError: null,
      summary: ambiguity
        ? `存在 ${search.states.length} 套能解释整份记录的补记；最早仍说不准的是第 ${ambiguity.playNumber} 张（第 ${ambiguity.trickNumber} 墩${ambiguity.slotLabel}，${ambiguity.seatName} 的 ${ambiguity.cardLabel}）报色，可行选择为 ${ambiguity.choiceLabels.join(' / ')}。请记录员补证该报色后再重播。`
        : `存在 ${search.states.length} 套合法补记，但未能定位最早分歧。`,
    };
  }

  const state = search.states[0];
  const completion = [...state.reports];
  const frames = replayDualCompletion(record, completion);
  const finalFrame = frames.at(-1);
  return {
    status: 'unique',
    kind: DUAL_LEDGER_KIND,
    record: publicRecord(record),
    completion,
    completionByPlay: record.plays.map((play, i) => ({
      index: i,
      cardId: play.card.id,
      cardLabel: cardLabelOf(play.card),
      reported: completion[i],
      reportedLabel: suitLabel(completion[i]),
      missing: play.missing,
      inferred: play.missing,
    })),
    frames,
    tricks: finalFrame.history,
    wins: finalFrame.wins,
    contracts: record.contracts.map(pair => [...pair]),
    scores: finalFrame.scores,
    rankings: finalFrame.rankings,
    complete: finalFrame.complete,
    ambiguity: null,
    firstError: null,
    summary: uniqueSummary(record, state, frames),
  };
}

function publicRecord(record) {
  return {
    openingTrump: record.openingTrump,
    openingTrumpLabel: suitLabel(record.openingTrump),
    contracts: record.contracts.map(pair => [...pair]),
    hands: record.hands.map(hand => hand.map(card => ({
      id: card.id,
      suit: card.suit,
      rank: card.rank,
      secondSuit: card.secondSuit,
      marks: [...card.marks],
      label: cardLabelOf(card),
    }))),
    plays: record.plays.map(play => ({
      index: play.index,
      cardId: play.card.id,
      cardLabel: cardLabelOf(play.card),
      report: play.report,
      missing: play.missing,
      seat: play.seat,
    })),
    notes: record.notes.map(note => ({ ...note, source: undefined })),
  };
}

export function resolveDualLedgerText(text) {
  return resolveDualLedger(JSON.parse(text));
}

export function formatDualResolutionText(result) {
  const lines = [result.summary];
  if (result.status === 'unique' && result.complete) {
    lines.push('逐墩结果：');
    for (const trick of result.tricks) {
      const plays = trick.cards.map(play =>
        `${seatNames[play.seat]} ${play.card.label}→报${play.reportLabel}${play.reportSource === 'inferred' ? '（补）' : ''}`).join(' / ');
      lines.push(`  第${trick.index + 1}墩 首${trick.leadLabel} 主${trick.trumpLabel}｜${plays} → ${trick.winnerName}赢，下墩主${trick.nextTrumpLabel}`);
    }
    lines.push(`得分：${result.scores.map((score, seat) => `${seatNames[seat]} ${score}`).join('，')}`);
    lines.push(`排名：${result.rankings.map(item => `第${item.rank}名 ${seatNames[item.seat]}（${item.score}分）`).join('；')}`);
  } else if (result.status === 'ambiguous' && result.ambiguity) {
    const a = result.ambiguity;
    lines.push(`分歧位置：第 ${a.playNumber} 张 / 第 ${a.trickNumber} 墩${a.slotLabel} / ${a.seatName} / ${a.cardLabel}`);
    lines.push(`可行报色：${a.choiceLabels.join('、')}`);
  } else if (result.status === 'impossible' && result.firstError) {
    const e = result.firstError;
    lines.push(`位置：第 ${e.position.playNumber} 张 / 第 ${e.position.trickNumber} 墩${e.position.stage === 'trick-record' ? '墩记' : '出牌'}`);
    lines.push(`原因：${e.message}`);
  }
  return lines.join('\n');
}
