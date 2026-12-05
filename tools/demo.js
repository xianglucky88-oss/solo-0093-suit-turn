import assert from 'node:assert/strict';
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
import { createPractice, applyPracticeAction, legalPracticeActions, practiceActionKey, validatePracticeSetup } from '../domain/practice.js';
import { choosePracticeAction, canDelegate } from '../domain/practice-bot.js';
const seed=718, goals=[1,1];
const start=createTable(seed,goals);
const exchangeSetup={leadSeat:0,trump:'wave',hands:[['ember-2','ember-6'],['wave-2','leaf-4'],['leaf-5','leaf-6']],rack:['ember-3','leaf-1']};
function keys(table){return legalPracticeActions(table).map(practiceActionKey);}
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
  rejected() {assert.throws(()=>playCard(start,'wrong'));assert.throws(()=>validateRecord({version:1,seed,goals,moves:['wrong']}));return '非法出牌拒绝';},
  practiceSetup() {assert.throws(()=>validatePracticeSetup({...exchangeSetup,rack:['ember-3','ember-2']}));assert.throws(()=>validatePracticeSetup({...exchangeSetup,trump:'wind'}));return validatePracticeSetup(exchangeSetup).rack;},
  exchangeRule() {let t=createPractice(exchangeSetup);assert.deepEqual(keys(t),['hand:ember-2','hand:ember-6','exchange:ember-3:ember-2','exchange:ember-3:ember-6','exchange:leaf-1:ember-2','exchange:leaf-1:ember-6']);t=applyPracticeAction(t,{kind:'hand',card:'ember-2'});assert.deepEqual(keys(t),['exchange:ember-3:wave-2','exchange:ember-3:leaf-4']);assert(canDelegate(t));return keys(t);},
  illegal() {const t=createPractice(exchangeSetup);assert.throws(()=>applyPracticeAction(t,{kind:'hand',card:'leaf-5'}));assert.deepEqual(legalPracticeActions(t),legalPracticeActions(t));return '非法动作不更动手牌与架牌';},
  delegate() {const t=createPractice(exchangeSetup);const played=applyPracticeAction(t,{kind:'hand',card:'ember-2'});assert.deepEqual(choosePracticeAction(played),{kind:'exchange',take:'ember-3',give:'leaf-4'});return practiceActionKey(choosePracticeAction(played));},
  delegateFallback() {const probe=createPractice({leadSeat:0,trump:'leaf',hands:[['ember-6','leaf-3'],['ember-1','ember-2'],['leaf-5','wave-4']],rack:['leaf-1','wave-2']});
    let t=applyPracticeAction(probe,{kind:'exchange',take:'leaf-1',give:'ember-6'});
    const picked=choosePracticeAction(t);assert.equal(practiceActionKey(picked),'hand:ember-1');return practiceActionKey(picked);},
  practiceTricks() {let t=createPractice(exchangeSetup);t=applyPracticeAction(t,{kind:'hand',card:'ember-2'});t=applyPracticeAction(t,{kind:'exchange',take:'ember-3',give:'leaf-4'});t=applyPracticeAction(t,{kind:'hand',card:'leaf-5'});assert.equal(t.trump,'ember');assert.equal(t.seat,1);assert.equal(t.rack.includes('leaf-4'),true);t=applyPracticeAction(t,{kind:'hand',card:'wave-2'});t=applyPracticeAction(t,{kind:'exchange',take:'leaf-1',give:'leaf-6'});assert.equal(t.trick.length,2);t=applyPracticeAction(t,{kind:'hand',card:'ember-6'});assert.equal(t.finished,true);assert.deepEqual(t.history.map(tr=>tr.winner),[1,0]);assert.deepEqual(t.wins,[1,1,0]);return t.history.map(tr=>[tr.winner,tr.trump]);},
};
const requested=process.argv[2];
if(requested&&!Object.hasOwn(checks,requested)) throw new Error('没有该演示');
for(const [id,check] of Object.entries(checks)) if(!requested||requested===id) console.log(id,JSON.stringify(check()));
