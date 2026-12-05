// 验收夹具：A、B、C 顺时针，A 首攻，潮为开场主色，三席每半各承诺一墩。
// 六墩依次按席记录实际打出的牌；各席起手即各自在本半局打出的六张牌。
import { cardName } from './cards.js';

const trickRows = [
  ['A', '火一'], ['B', '叶一'], ['C', '潮二'],
  ['C', '火三'], ['A', '火四'], ['B', '潮三'],
  ['B', '火二'], ['C', '叶二'], ['A', '潮五'],
  ['A', '叶三'], ['B', '火六'], ['C', '潮六'],
  ['C', '潮一'], ['A', '叶五'], ['B', '潮四'],
  ['B', '叶四'], ['C', '叶六'], ['A', '火五'],
];

function handsFromRows() {
  const hands = { A: [], B: [], C: [] };
  for (const [seat, card] of trickRows) hands[seat].push(card);
  return [hands.A, hands.B, hands.C];
}

export function acceptanceSetup() {
  return {
    openingTrump: 'wave',
    hands: handsFromRows(),
    pledges: [[1, 1], [1, 1], [1, 1]],
  };
}

export function playActions() {
  return trickRows.map(([seat, card]) => ({ type: 'play', seat, card }));
}

// 标准时点：A 在第一墩后申诉 B（火二或火六）；C 在第二墩后申诉 B（只接受火二）。
export function canonicalActions() {
  const actions = [];
  trickRows.forEach((row, index) => {
    actions.push({ type: 'play', seat: row[0], card: row[1] });
    if (index === 2) {
      actions.push({
        type: 'appeal',
        appeal: {
          trickIndex: 0,
          appellant: 'A',
          respondent: 'B',
          candidates: ['火二', '火六'],
        },
      });
    }
    if (index === 5) {
      actions.push({
        type: 'appeal',
        appeal: {
          trickIndex: 1,
          appellant: 'C',
          respondent: 'B',
          candidates: ['火二'],
        },
      });
    }
  });
  return actions;
}

// 迟到变体：第二件申诉被移到火二亮出（第三墩）以后，应报迟到并拒绝。
export function lateAppealActions() {
  const actions = [];
  let secondAppealInserted = false;
  trickRows.forEach((row, index) => {
    actions.push({ type: 'play', seat: row[0], card: row[1] });
    if (index === 2) {
      actions.push({
        type: 'appeal',
        appeal: {
          trickIndex: 0,
          appellant: 'A',
          respondent: 'B',
          candidates: ['火二', '火六'],
        },
      });
    }
    if (index === 8 && !secondAppealInserted) {
      actions.push({
        type: 'appeal',
        appeal: {
          trickIndex: 1,
          appellant: 'C',
          respondent: 'B',
          candidates: ['火二'],
        },
      });
      secondAppealInserted = true;
    }
  });
  return actions;
}

export const expectedHands = () => handsFromRows().map(hand => hand.map(cardName));
