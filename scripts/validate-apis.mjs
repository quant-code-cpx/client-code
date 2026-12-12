#!/usr/bin/env node
/**
 * 对照本地 Swagger 检查业务 POST 调用。默认使用 ../server-code/swagger.json。
 * node scripts/validate-apis.mjs [--openapi 文件] [--json] [--deep] [--verbose] [--fix]
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

import { inspectCalls, compareCalls, resolveOpenApi } from './api-contracts.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const { values } = parseArgs({
  options: {
    openapi: { type: 'string' },
    json: { type: 'boolean' },
    deep: { type: 'boolean' },
    verbose: { type: 'boolean' },
    fix: { type: 'boolean' },
  },
});

function printReport({ summary, results, unchecked, issues }) {
  console.log('POST 路径匹配 ' + summary.matched + '/' + summary.frontend_endpoints);
  console.log(
    '调用点 ' +
      summary.call_sites +
      '，请求顶层字段已核对 ' +
      summary.verified +
      '，仅路径匹配 ' +
      summary.path_only +
      '，无法判定 ' +
      summary.unchecked
  );
  for (const item of results) {
    if (item.status === 'verified' && !values.verbose) continue;
    const label = {
      'path-only': '仅路径匹配，无请求字段',
      verified: '请求字段已核对',
      mismatch: '请求字段不一致',
    };
    console.log(label[item.status], item.url, item.file + ':' + item.line);
  }
  for (const item of unchecked) {
    console.log('未核对', item.url ?? '动态路径', item.file + ':' + item.line, item.reason);
  }
  for (const item of issues) {
    if (item.severity === 'INFO' && !values.verbose) continue;
    console.log(
      item.severity,
      item.url,
      item.file ? item.file + ':' + item.line : '',
      item.field ?? '',
      item.message
    );
  }
  console.log('错误 ' + summary.errors + '，警告 ' + summary.warnings + '，提示 ' + summary.info);
}

try {
  const selected = resolveOpenApi(
    root,
    values.openapi ? path.resolve(values.openapi) : process.env.OPENAPI_PATH
  );
  const doc = JSON.parse(fs.readFileSync(selected, 'utf8'));
  if (!doc?.paths || typeof doc.paths !== 'object')
    throw new Error('OpenAPI 缺少 paths，文件 ' + selected);
  const source = path.join(root, 'src/api');
  if (
    values.fix &&
    doc.paths['/api/research-note/stock']?.post &&
    !doc.paths['/api/research-note/by-stock']?.post
  ) {
    const file = path.join(source, 'research-note.ts');
    const before = fs.readFileSync(file, 'utf8');
    const after = before.replaceAll("'/api/research-note/by-stock'", "'/api/research-note/stock'");
    if (before !== after) fs.writeFileSync(file, after);
  }
  const files = fs
    .readdirSync(source, { recursive: true, encoding: 'utf8' })
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.d.ts') && !file.includes('__tests__')
    )
    .map((file) => path.join(source, file));
  const calls = inspectCalls(root, files);
  const result = compareCalls(calls, doc, values.deep);
  if (values.json) console.log(JSON.stringify(result, null, 2));
  else printReport(result);
  if (result.summary.errors) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
