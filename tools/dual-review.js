#!/usr/bin/env node
// 双印记简记回顾命令：node tools/dual-review.js tools/sample-dual-unique.json [--json]
import { readFile } from 'node:fs/promises';
import { resolveDualLedger, formatDualResolutionText } from '../domain/dual-ledger.js';

const args = process.argv.slice(2);
const jsonOutput = args.includes('--json');
const path = args.find(arg => !arg.startsWith('--'));

if (!path) {
  console.error('用法：node tools/dual-review.js <双印记简记.json> [--json]');
  process.exit(2);
}

try {
  const raw = await readFile(path, 'utf8');
  const record = JSON.parse(raw);
  const result = resolveDualLedger(record);
  if (jsonOutput) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatDualResolutionText(result));
  }
  // 歧义与无补记都不是可直接重播的唯一回顾；CLI 以非零状态便于流水线识别。
  process.exitCode = result.status === 'unique' ? 0 : 1;
} catch (error) {
  console.error(`无法读取或解析简记：${error.message}`);
  process.exitCode = 2;
}
