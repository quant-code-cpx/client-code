#!/usr/bin/env node
/** 离线更新已有 MSW 样本，保留同一模块的其他响应。 */
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';

import { validateMockResponse } from './mock-response.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const usage = [
  'mock:generate 只离线更新已存在的演示样本，不访问后端。',
  '用法  yarn mock:generate <模块> <样本名> <已脱敏响应.json>',
  '示例  yarn mock:generate notification unreadCount ./response.json',
  '需要联网采集时请使用 yarn mock:capture，采集前请设置本地演示账户的 MOCK_ACCESS_TOKEN。',
].join('\n');

function main(args) {
  if (args.length === 0 || args[0] === '--help') {
    console.log(usage);
    return;
  }
  const [group, key, input] = args;
  if (args.length !== 3 || !/^[a-z][a-z0-9-]*$/.test(group)) throw new Error(usage);
  const target = resolve(root, 'src/mocks/data', group + '.json');
  const samples = JSON.parse(readFileSync(target, 'utf8'));
  if (!Object.hasOwn(samples, key)) throw new Error('目标模块没有此样本，请核对模块名和样本名');
  const response = JSON.parse(readFileSync(resolve(input), 'utf8'));
  validateMockResponse(response, process.env.MOCK_ACCESS_TOKEN);
  samples[key] = response;
  writeFileSync(target, JSON.stringify(samples, null, 2) + '\n', 'utf8');
  console.log(`已更新 src/mocks/data/${group}.json 中的 ${key}`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  // 解析器错误可能包含原始响应片段。
  console.error(error instanceof SyntaxError ? '样本不是有效 JSON' : error.message);
  process.exitCode = 1;
}
