import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rankScores } from '../domain/ranking.js';
assert.deepEqual(rankScores([4, 9, 9]).map(({ seat, rank }) => [seat, rank]), [[1, 1], [2, 1], [0, 3]]);
console.log('通过 · 并列排名');
import { deal } from '../domain/deal.js';
import { createTable } from '../domain/table-state.js';
import { playCard } from '../domain/tricks.js';
import { legalCards } from '../domain/legal-cards.js';
import { chooseCard } from '../domain/bot-turn.js';
import { winningPlay } from '../domain/winner.js';
import { scoreContracts } from '../domain/scoring.js';
import { replay, validateRecord } from '../domain/replay.js';
import { publicView } from '../domain/public-view.js';
import { analyzeFourthTrick, findPolicyRefutation } from '../domain/practice.js';
import { findSamplePracticeTable } from './practice-sample.js';
const seed=718, goals=[1,1];
const start=createTable(seed,goals);
function playFull() {
  const moves=[];
  let table=start;
  while (!table.scores) {
    const {id}=chooseCard(table);
    moves.push(id);
    table=playCard(table,id);
  }
  return {table,moves};
}
const checks={
  deal() {const hands=deal(seed); assert.equal(new Set(hands.flat()).size,18); assert.deepEqual(hands,deal(seed)); return hands.map(hand=>hand.length);},
  contract() {assert.throws(()=>createTable(seed,[4,0])); assert.deepEqual(start.contracts[0],goals);return publicView(start).ownGoals;},
  follow() {const cards=legalCards(['leaf-3','wave-6'],[{card:{suit:'leaf'}}]); assert.deepEqual(cards.map(c=>c.id),['leaf-3']); return cards;},
  trump() {const trick=[{seat:0,card:{suit:'leaf',rank:6}},{seat:1,card:{suit:'wave',rank:1}}]; assert.equal(winningPlay(trick,'wave').seat,1); return winningPlay(trick,'wave');},
  turn() {const {table}=playFull(); assert.equal(table.history.length,6); table.history.slice(1).forEach((t,i)=>{assert.equal(t.cards[0].seat,table.history[i].winner);assert.equal(t.trump,table.history[i].nextTrump);});return table.history.map(t=>t.trump);},
  score() {const {table}=playFull();assert.deepEqual(table.scores,scoreContracts(table.contracts,table.wins)); for(const half of [0,1]) assert.equal(table.wins.reduce((n,w)=>n+w[half],0),3); assert.deepEqual(scoreContracts([[0,1]],[[0,2]]),[4]);return table.scores;},
  review() {const {table,moves}=playFull();assert.deepEqual(replay(seed,goals,moves).at(-1),table); return moves.length;},
  privateView() {assert(!Object.hasOwn(publicView(start),'hands'));assert.equal(publicView(start).revealedGoals,null); assert(publicView(playFull().table).revealedGoals); return '结约前隐藏另外两席的牌与契约';},
  practice() {
    const table = findSamplePracticeTable(seed, goals);
    const report = analyzeFourthTrick({ ownHand:table.hands[0], history:table.history, trump:table.trump, target:goals[1] });
    assert.equal(report.compatibleDealCount, 20);
    assert.deepEqual(report.openings.map(o => [o.leadId, o.status]), [
      ['wave-2','doomed'], ['leaf-4','public-guaranteed'], ['leaf-5','public-guaranteed'],
    ]);
    for (const opening of report.openings) {
      if (opening.strategy) assert.equal(findPolicyRefutation(report, opening.leadId, opening.strategy.responses), null);
    }
    const ambiguity = JSON.parse(readFileSync(new URL('../examples/perfect-only-public-ambiguity.json', import.meta.url), 'utf8'));
    const ambiguityReport = analyzeFourthTrick({ ownHand:ambiguity.ownHand, history:ambiguity.history, trump:ambiguity.trump, target:ambiguity.target });
    assert.equal(ambiguityReport.compatibleDealCount, 6);
    assert.equal(ambiguityReport.openings.find(o => o.leadId === 'ember-4').status, 'perfect-only');
    return report.openings.map(o => `${o.leadId}:${o.status}`);
  },
  rejected() {assert.throws(()=>playCard(start,'wrong'));assert.throws(()=>validateRecord({version:1,seed,goals,moves:['wrong']}));return '非法出牌拒绝';},
};
const requested=process.argv[2];
if(requested&&!Object.hasOwn(checks,requested)) throw new Error('没有该演示');
for(const [id,check] of Object.entries(checks)) if(!requested||requested===id) console.log(id,JSON.stringify(check()));
