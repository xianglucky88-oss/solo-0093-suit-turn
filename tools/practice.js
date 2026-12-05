import { readFile } from 'node:fs/promises';
import {
  analyzeFourthTrick,
  findPolicyRefutation,
  responseMapForChoice,
} from '../domain/practice.js';
import { cardById } from '../domain/deck.js';
import { cardLabel } from '../ui/card-label.js';
import { seatNames } from '../domain/turn.js';
import { suitNames } from '../domain/suits.js';
import { validateRecord } from '../domain/replay.js';
import { findSamplePracticeTable } from './practice-sample.js';

const args = process.argv.slice(2);
const jsonOutput = args.includes('--json');
const positional = args.filter(arg => !arg.startsWith('--'));
const targetOverride = positional.find(arg => /^\d+$/.test(arg));
const source = positional.find(arg => arg !== targetOverride);

function text(cardId) {
  const card = cardById.get(cardId);
  return card ? cardLabel(card) : cardId;
}

function counterexampleSummary(counterexample) {
  if (!counterexample) return '没有拆穿过程';
  if (counterexample.kind !== 'line') return `应对无效：${counterexample.kind}`;
  const line = counterexample.continuationTricks.map((trick, index) => {
    const plays = trick.cards.map(play => `${seatNames[play.seat]} ${cardLabel(play.card)}`).join(' / ');
    return `第${4 + index}墩 ${plays} → ${seatNames[trick.winner]}赢`;
  }).join('；');
  return `${counterexample.dealId}（${counterexample.outcome === 'overshoot' ? '多赢' : '少赢'}，${counterexample.playerWins}/${counterexample.target}）：${line}`;
}

async function loadInput() {
  if (!source || source === 'sample') {
    const table = findSamplePracticeTable();
    return {
      ownHand: table.hands[0],
      history: table.history,
      trump: table.trump,
      target: targetOverride === undefined ? 1 : Number(targetOverride),
    };
  }

  const raw = JSON.parse(await readFile(source, 'utf8'));
  const target = targetOverride === undefined ? raw.target ?? raw.goals?.[1] : Number(targetOverride);

  if (raw.ownHand && raw.history) {
    return { ownHand: raw.ownHand, history: raw.history, trump: raw.trump, target };
  }
  if (raw.moves && raw.goals) {
    const frames = validateRecord(raw);
    const frame = frames.find(item => item.history.length === 3 && item.trick.length === 0 && item.seat === 0);
    if (!frame) throw new Error('回顾记录中没有“前三墩完成且轮到本席领出第四墩”的帧');
    return { ownHand: frame.hands[0], history: frame.history, trump: frame.trump, target };
  }
  throw new Error('输入 JSON 须是第四墩公开投影，或包含 seed/goals/moves 的逐墩回顾记录');
}

const input = await loadInput();
const report = analyzeFourthTrick(input);

if (jsonOutput) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`换色盟约 · 第四墩起手推演`);
  console.log(`后半确切目标：${report.target} 墩；当前主色：${suitNames[report.trump]}；相容分牌：${report.compatibleDealCount} 份`);
  for (const opening of report.openings) {
    const badge = opening.status === 'public-guaranteed'
      ? '公开可保'
      : opening.status === 'perfect-only'
        ? '看清暗牌才可保'
        : '存在死局分牌';
    console.log(`\n[${badge}] 起手 ${text(opening.leadId)}`);
    if (opening.status === 'doomed') {
      console.log(`  事先看清也保不住的相容分牌：${opening.perfectImpossibleDealIds.join('、')}`);
    }
    if (opening.status === 'perfect-only') {
      console.log(`  全部 ${report.compatibleDealCount} 份相容分牌在逐份全知条件下都有保约策略；共同公开策略不存在，明细可用 --json 查看`);
    }
    if (opening.strategy) {
      const meaningful = Object.entries(opening.strategy.responses).length;
      console.log(`  求解器统一应对：已验证对全部相容分牌与合法对手打法无拆穿（节点映射 ${meaningful} 条）`);
      const solverCe = findPolicyRefutation(report, opening.leadId, opening.strategy.responses);
      console.log(`  求解器应对复盘：${counterexampleSummary(solverCe)}`);
    }
    for (const cardId of report.ownHand.filter(id => id !== opening.leadId)) {
      const choice = `fixed:${cardId}`;
      const responses = responseMapForChoice(opening, choice);
      const counterexample = findPolicyRefutation(report, opening.leadId, responses);
      console.log(`  具体应对“第五墩优先 ${text(cardId)}”：${counterexampleSummary(counterexample)}`);
    }
  }
}
