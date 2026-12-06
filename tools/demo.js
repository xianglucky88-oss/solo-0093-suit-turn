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
import { resolveCellExchange } from '../domain/exchange.js';
import { redeemCells } from '../domain/redemption.js';
import { scoreCellHalf } from '../domain/cell-scoring.js';
import { startRound, playerMove, confirmExchange, enterSecondHalf } from '../ui/round.js';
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
  exchange() {
    const cells=[
      {id:'cell-0',initialOwner:0,owner:0,suit:null,sequence:0},
      {id:'cell-1',initialOwner:1,owner:1,suit:'leaf',sequence:1},
      {id:'cell-2',initialOwner:2,owner:2,suit:null,sequence:2},
    ];
    const reports=[
      {seat:0,outgoing:[{cellId:'cell-0',price:2,acceptSeats:[1,2]}],incoming:[{cellId:'cell-1',price:3,acceptSeats:[1]}]},
      {seat:1,outgoing:[{cellId:'cell-1',price:3,acceptSeats:[0]}],incoming:[{cellId:'cell-0',price:2,acceptSeats:[0]}]},
      {seat:2,incoming:[{cellId:'cell-0',price:2,acceptSeats:[0]}]},
    ];
    const market=resolveCellExchange({cells,reports});
    assert.equal(market.objective.tradedCells,2);
    assert.equal(market.objective.priceSum,5);
    assert.deepEqual(market.transfers.map(t=>t.toSeat),[1,0]);

    const redemption=redeemCells([
      {id:'leaf-cell',owner:0,suit:'leaf',sequence:0},
      {id:'any-cell',owner:0,suit:null,sequence:1},
    ],[
      {winner:0,nextTrump:'leaf',trickNumber:4,cards:[{seat:0,card:{id:'leaf-1',suit:'leaf',rank:1}}]},
      {winner:0,nextTrump:'wave',trickNumber:5,cards:[{seat:0,card:{id:'wave-1',suit:'wave',rank:1}}]},
    ]);
    assert.equal(redemption.maximumRedeemed,2);
    assert.deepEqual(redemption.redemptions.map(r=>r.cellId),['leaf-cell','any-cell']);
    const score=scoreCellHalf({
      cells:[
        {id:'leaf-cell',owner:0,suit:'leaf'},
        {id:'any-cell',owner:0,suit:null},
      ],
      tricks:[
        {winner:0,nextTrump:'leaf',cards:[{seat:0,card:{suit:'leaf'}}]},
        {winner:0,nextTrump:'wave',cards:[{seat:0,card:{suit:'wave'}}]},
      ],
      wins:[[0,2],[0,0],[0,0]],
    });
    assert.equal(score.scores[0],6);
    return {market:market.objective,transfers:market.transfers.map(t=>`${t.cellId}:${t.fromSeat}→${t.toSeat}@${t.price}`),redemption:redemption.redemptions.map(r=>`${r.cellId}@第${r.trickNumber}墩`),secondHalfScore:score.scores[0]};
  },
  exchangeFlow() {
    let round=startRound({seed,goals});
    for(let i=0;i<3&&round.phase==='first';i++){const {id}=chooseCard(round.table);round=playerMove(round,id);}
    assert.equal(round.phase,'exchange');
    const draft=structuredClone(round.exchange.draft);
    draft.incoming.forEach(row=>{row.request=true;});
    round=confirmExchange(round,draft);
    assert.equal(round.exchange.result.objective.tradedCells,4);
    round=enterSecondHalf(round);
    let guard=0;
    while(round.phase!=='finished'&&guard++<10){const {id}=chooseCard(round.table);round=playerMove(round,id);}
    assert.equal(round.phase,'finished');
    assert.equal(round.moves.length,18);
    assert.deepEqual(round.table.scores,[-8,3,3]);
    return {firstHalf:round.firstHalfScores,secondHalf:round.cellSettlement.scores,totals:round.table.scores,transfers:round.exchange.result.transfers.length};
  },
  rejected() {assert.throws(()=>playCard(start,'wrong'));assert.throws(()=>validateRecord({version:1,seed,goals,moves:['wrong']}));return '非法出牌拒绝';},
};
const requested=process.argv[2];
if(requested&&!Object.hasOwn(checks,requested)) throw new Error('没有该演示');
for(const [id,check] of Object.entries(checks)) if(!requested||requested===id) console.log(id,JSON.stringify(check()));
