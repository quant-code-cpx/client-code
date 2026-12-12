import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';

import { resolveDiffBase, changedCoverage } from '../coverage-diff-base.mjs';

test('push 必须按推送前的提交计算整个区间', () => {
  const before = 'a'.repeat(40);
  const env = { GITHUB_EVENT_NAME: 'push', GITHUB_EVENT_BEFORE: before };
  assert.equal(
    resolveDiffBase(env, (ref) => ref === before),
    before
  );
  assert.throws(() => resolveDiffBase(env, () => false), /比较基线/);
  for (const value of [undefined, '', '0'.repeat(40)]) {
    assert.throws(
      () => resolveDiffBase({ ...env, GITHUB_EVENT_BEFORE: value }, () => true),
      /比较基线/
    );
  }
});

test('PR 比较目标分支，允许显式指定基线，本地保留工作区模式', () => {
  const env = { GITHUB_EVENT_NAME: 'pull_request', GITHUB_BASE_REF: 'main' };
  assert.equal(
    resolveDiffBase(env, (ref) => ref === 'origin/main'),
    'origin/main'
  );
  assert.throws(() => resolveDiffBase(env, () => false), /目标分支/);
  assert.equal(
    resolveDiffBase({ ...env, COVERAGE_DIFF_BASE: 'HEAD^' }, () => true),
    'HEAD^'
  );
  assert.equal(
    resolveDiffBase({}, () => false),
    'HEAD'
  );
});

test('新增文件在本地未暂存和已暂存状态计入相同的可执行行', () => {
  const name = 'src/utils/new.ts';
  const coverage = new Map([
    [
      name,
      new Map([
        [1, 0],
        [3, 0],
      ]),
    ],
  ]);
  const untracked = changedCoverage(coverage, new Map(), [name]);
  const staged = changedCoverage(coverage, new Map([[name, new Set([1, 2, 3])]]), []);
  assert.deepEqual(untracked, staged);
  assert.deepEqual(untracked.rows, [{ file: name, covered: 0, total: 2 }]);
});

test('本地新增文件排除测试和模拟数据，单列缺少 LCOV 的生产文件', () => {
  const files = [
    'src/test/deferred.ts',
    'src/utils/__tests__/new.test.ts',
    'src/mocks/data/stock.ts',
    'src/pages/new.tsx',
    'src/types/agent/generated.ts',
    'src/vite-env.d.ts',
    'src/utils/helper.json',
    'src/sections/feature/panel.tsx',
  ];
  const result = changedCoverage(new Map(), new Map(), files);
  assert.deepEqual(result, { rows: [], missing: ['src/sections/feature/panel.tsx'] });
});

test('本地 CLI 对只有未跟踪业务文件且零命中的工作区返回失败', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coverage-diff-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const script = fileURLToPath(new URL('../check-changed-coverage.mjs', import.meta.url));
  // 只读使用当前仓库的 HEAD；索引、工作区与真实工程隔离，全程不暂存。
  const gitDir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], {
    cwd: path.dirname(script),
    encoding: 'utf8',
  }).trim();
  const env = {
    ...process.env,
    GIT_DIR: gitDir,
    GIT_WORK_TREE: root,
    GIT_INDEX_FILE: path.join(root, 'index'),
    GIT_OPTIONAL_LOCKS: '0',
    COVERAGE_DIFF_BASE: 'HEAD',
  };
  fs.mkdirSync(path.join(root, 'src/utils/__tests__'), { recursive: true });
  fs.mkdirSync(path.join(root, 'coverage'));
  fs.writeFileSync(path.join(root, '.gitignore'), '/src/utils/excluded.ts\n');
  const files = [
    'src/utils/added.ts',
    'src/utils/excluded.ts',
    'src/utils/__tests__/added.test.ts',
  ];
  for (const file of files) fs.writeFileSync(path.join(root, file), 'export const value = 1;\n');
  const lcov = files
    .map((file, index) => 'SF:' + file + '\nDA:1,' + (index === 0 ? 0 : 1) + '\nend_of_record\n')
    .join('');
  fs.writeFileSync(path.join(root, 'coverage/lcov.info'), lcov);
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8', env });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /src\/utils\/added\.ts \(0\/1\)/);
  assert.doesNotMatch(result.stdout, /excluded|__tests__/);
});
