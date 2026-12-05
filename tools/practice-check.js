import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createTable } from '../domain/table-state.js';
import { playCard } from '../domain/tricks.js';
import { legalCards } from '../domain/legal-cards.js';
import {
  analyzeFourthTrick,
  enumerateCompatibleDeals,
  findPolicyRefutation,
  responseMapForChoice,
} from '../domain/practice.js';
import { findSamplePracticeTable } from './practice-sample.js';

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function randomFourthLeadState(rng) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const seed = Math.floor(rng() * 4294967296);
    let table = createTable(seed, [1, 1]);
    while (table.history.length < 3) {
      const choices = legalCards(table.hands[table.seat], table.trick);
      const card = choices[Math.floor(rng() * choices.length)];
      table = playCard(table, card.id);
    }
    if (table.seat === 0 && table.trick.length === 0) return table;
  }
  throw new Error('未能生成第四墩本席领出的随机公开局面');
}

function replayCounterexample(sourceTable, report, counterexample, target) {
  const replay = {
    ...sourceTable,
    hands: [
      [...report.ownHand],
      [...counterexample.assignment[1]],
      [...counterexample.assignment[2]],
    ],
    trick: [],
    seat: 0,
    trump: report.trump,
    history: sourceTable.history,
    wins: sourceTable.wins?.map(counts => [...counts]) ?? [[0, 0], [0, 0], [0, 0]],
    contracts: sourceTable.contracts ?? [[target, target], [0, 0], [0, 0]],
    scores: null,
  };

  let table = replay;
  for (const trick of counterexample.continuationTricks) {
    for (const play of trick.cards) table = playCard(table, play.card.id);
  }
  assert.equal(table.history.length, 6, '拆穿过程必须完整走完后三墩');
  assert.equal(table.wins[0][1], counterexample.playerWins, '实际重放的后半赢墩须与证据一致');
  assert.notEqual(counterexample.playerWins, target, '拆穿过程必须确实违反确切目标');
  return table;
}

function checkReport(table, target) {
  const report = analyzeFourthTrick({
    ownHand: table.hands[0],
    history: table.history,
    trump: table.trump,
    target,
  });

  if (table.hands?.[1]) {
    const actualDeal = report.deals.find(deal =>
      deal.hands[1].length === table.hands[1].length
      && deal.hands[1].every(id => table.hands[1].includes(id))
      && deal.hands[2].every(id => table.hands[2].includes(id)));
    assert.ok(actualDeal, '相容分牌枚举必须包含生成该公开记录的真实分牌（测试侧已知）');
  }

  for (const opening of report.openings) {
    assert.equal(opening.leadId.length > 0, true);
    if (opening.status === 'public-guaranteed') {
      assert.ok(opening.publicGuaranteed);
      assert.ok(opening.perfectInfoPossibleForEveryDeal);
      assert.ok(opening.strategy, '稳保起手必须返回统一应对');
      const verified = findPolicyRefutation(report, opening.leadId, opening.strategy.responses);
      assert.equal(verified, null, '求解器策略不应存在拆穿过程');
      assert.equal(opening.verification.guaranteed, true);
    } else if (opening.status === 'perfect-only') {
      assert.equal(opening.publicGuaranteed, false);
      assert.equal(opening.perfectInfoPossibleForEveryDeal, true);
      assert.deepEqual(opening.perfectImpossibleDealIds, []);
      assert.equal(opening.strategy, null);
    } else {
      assert.equal(opening.status, 'doomed');
      assert.equal(opening.perfectInfoPossibleForEveryDeal, false);
      assert.ok(opening.perfectImpossibleDealIds.length > 0);
      assert.equal(opening.strategy, null);
    }

    const choices = [];
    if (opening.strategy) choices.push('solver');
    for (const id of report.ownHand.filter(cardId => cardId !== opening.leadId)) {
      choices.push(`fixed:${id}`);
    }

    for (const choice of choices) {
      const responses = responseMapForChoice(opening, choice);
      const counterexample = findPolicyRefutation(report, opening.leadId, responses);
      if (opening.status === 'public-guaranteed' && choice === 'solver') {
        assert.equal(counterexample, null);
        continue;
      }
      if (opening.status !== 'public-guaranteed') {
        assert.ok(counterexample, `非稳保起手的具体应对 ${choice} 必须能找到拆穿过程`);
      }
      if (counterexample) {
        assert.equal(counterexample.kind, 'line');
        replayCounterexample(table, report, counterexample, target);
      }
    }
  }
  return report;
}

const rng = mulberry32(0x50524143);
let guaranteedLeads = 0;
let perfectOnlyLeads = 0;
let doomedLeads = 0;
const scenarios = 24;

for (let scenario = 0; scenario < scenarios; scenario += 1) {
  const table = randomFourthLeadState(rng);
  for (const target of [0, 1, 2, 3]) {
    const report = checkReport(table, target);
    for (const opening of report.openings) {
      if (opening.status === 'public-guaranteed') guaranteedLeads += 1;
      else if (opening.status === 'perfect-only') perfectOnlyLeads += 1;
      else doomedLeads += 1;
    }
  }
}

const sampleTable = findSamplePracticeTable();
const sampleReport = checkReport(sampleTable, 1);
const overshootOpening = sampleReport.openings.find(opening => opening.leadId === 'leaf-5');
const overshootCe = findPolicyRefutation(
  sampleReport, 'leaf-5', responseMapForChoice(overshootOpening, 'fixed:leaf-4'));
assert.equal(overshootCe?.kind, 'line');
assert.equal(overshootCe.outcome, 'overshoot');
assert.equal(overshootCe.playerWins, 2);
replayCounterexample(sampleTable, sampleReport, overshootCe, 1);
const undershootOpening = sampleReport.openings.find(opening => opening.leadId === 'wave-2');
const undershootCe = findPolicyRefutation(
  sampleReport, 'wave-2', responseMapForChoice(undershootOpening, 'fixed:leaf-4'));
assert.equal(undershootCe?.outcome, 'undershoot');
assert.equal(undershootCe.playerWins, 0);
replayCounterexample(sampleTable, sampleReport, undershootCe, 1);

const ambiguityRaw = JSON.parse(await readFile(
  new URL('../examples/perfect-only-public-ambiguity.json', import.meta.url), 'utf8'));
const ambiguityTable = {
  hands: { 0: ambiguityRaw.ownHand },
  history: ambiguityRaw.history,
  wins: [[0, 0], [0, 0], [0, 0]],
  contracts: [[ambiguityRaw.target, ambiguityRaw.target], [0, 0], [0, 0]],
};
const ambiguityReport = checkReport(ambiguityTable, ambiguityRaw.target);
const ambiguityLead = ambiguityReport.openings.find(opening => opening.leadId === 'ember-4');
assert.equal(ambiguityReport.compatibleDealCount, 6);
const ambiguityDeals = enumerateCompatibleDeals(ambiguityRaw.ownHand, ambiguityRaw.history).deals;
assert.ok(ambiguityDeals.every(deal =>
  !deal.hands[1].includes('ember-5') && deal.hands[2].includes('ember-5')),
'第一墩北席未跟火色时，不能把当时仍可跟出的 ember-5 分到北席');
assert.equal(ambiguityLead.status, 'perfect-only');
assert.equal(ambiguityLead.perfectInfo.byDeal.length, 6);
assert.ok(ambiguityLead.perfectInfo.byDeal.every(deal => deal.guaranteed && deal.responses));

console.log(`通过 · ${scenarios} 个随机公开局面 × 4 个目标，共检查 ${scenarios * 4 * 3} 个起手`);
console.log(`分类计数：公开可保 ${guaranteedLeads}；看清暗牌可保 ${perfectOnlyLeads}；存在死局分牌 ${doomedLeads}`);
console.log(`样本 seed=718 目标1：相容分牌 ${sampleReport.compatibleDealCount} 份；`
  + sampleReport.openings.map(o => `${o.leadId.replace('-', '')}=${o.status}`).join('，'));
console.log('歧义样本：ember-4=perfect-only（6 份相容分牌逐份全知可保，但无公开共同应对）');
