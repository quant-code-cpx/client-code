import os from 'node:os';
import fs from 'node:fs';
import test from 'node:test';
import path from 'node:path';
import assert from 'node:assert/strict';

import { inspectCalls, compareCalls, resolveOpenApi } from '../api-contracts.mjs';

test('TypeScript 调用提取覆盖嵌套泛型、对象方法、未知请求体和动态路径', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'api-contract-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, 'market.ts');
  fs.writeFileSync(
    file,
    `
    type Page<T> = { items: T[] };
    type UserQuery = { page: number; obsolete?: string };
    declare const apiClient: { post<T>(url: string, body?: unknown): Promise<T> };
    function postOnce<T>(path:string, body:unknown) {return apiClient.post<T>(path,body)}
    const user = {
      list: (query: UserQuery) => apiClient.post<Page<number>>('/api/user/list', query),
      logs: () => apiClient.post<Page<string>>('/api/tushare/admin/sync-logs', { page: 1 }),
      retry: () => apiClient.post<Page<string>>('/api/tushare/admin/retry-queue', { page: 1 }),
      tags: () => apiClient.post<{ tags: Array<{ tag: string } | string> }>('/api/research-note/tags'),
      dynamic: (url: string) => apiClient.post(url),
      opaque: (body: unknown) => apiClient.post('/api/opaque', body),
    };
  `
  );
  const calls = inspectCalls(root, [file]);
  const query = { type: 'object', properties: { page: { type: 'number' } }, required: ['page'] };
  const post = { requestBody: { content: { 'application/json': { schema: query } } } };
  const paths = {
    '/api/user/list': { post },
    '/api/tushare/admin/sync-logs': { post },
    '/api/tushare/admin/retry-queue': { post },
    '/api/research-note/tags': { post: {} },
    '/api/opaque': { post },
  };
  const report = compareCalls(calls, { paths });
  assert.equal(report.summary.matched, 5);
  assert.equal(report.summary.verified, 2);
  assert.deepEqual(
    report.issues.filter((issue) => issue.type === 'REQ_EXTRA_FIELD').map((issue) => issue.field),
    ['obsolete']
  );
  assert.deepEqual(
    report.unchecked.map((row) => row.url),
    [null, '/api/opaque']
  );
  assert.equal(
    calls.find((call) => call.url === '/api/user/list').response.fields.items.type,
    'number[]'
  );
});

test('显式指定的 OpenAPI 文件不存在时给出路径与配置提示', () => {
  assert.throws(
    () => resolveOpenApi('/missing', 'unavailable.json'),
    /unavailable.json.*OPENAPI_PATH/
  );
});

test('SSE 的默认端点和 JSON 请求、空对象及条件分支均参与核对', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'api-stream-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, 'sample.ts');
  fs.writeFileSync(
    file,
    `
    declare const options:{endpoint?:string};
    const endpoint=options.endpoint ?? '/api/stream';
    declare const authenticatedFetch: (path:string, options:unknown)=>Promise<unknown>;
    declare const apiClient:{post(path:string,body:unknown):Promise<unknown>};
    authenticatedFetch(endpoint, {method:'POST',body:JSON.stringify({runId:'r'})});
    const empty:Record<string,never>={};
    apiClient.post('/api/empty',empty);
    apiClient.post('/api/query', options.endpoint ? {runId:'r'} : {unknown:1});
  `
  );
  const schema = { properties: { runId: { type: 'string' } }, required: ['runId'] };
  const post = { requestBody: { content: { 'application/json': { schema } } } };
  const calls = inspectCalls(root, [file]);
  const report = compareCalls(calls, {
    paths: { '/api/stream': { post }, '/api/empty': { post: {} }, '/api/query': { post } },
  });
  assert.equal(report.summary.matched, 3);
  assert.equal(report.summary.path_only, 1);
  assert.equal(report.summary.verified, 1);
  assert.deepEqual(report.unchecked, []);
  assert.deepEqual(
    report.issues.map((row) => [row.url, row.type, row.field]),
    [
      ['/api/query', 'REQ_MISSING_REQUIRED', 'runId'],
      ['/api/query', 'REQ_EXTRA_FIELD', 'unknown'],
    ]
  );
});
