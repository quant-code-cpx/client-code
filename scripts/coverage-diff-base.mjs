/** 本地默认对比工作区，CI 必须提供可验证的提交，不能把自身当作基线。 */
export function resolveDiffBase(env, isGitRevision) {
  if (env.COVERAGE_DIFF_BASE) return env.COVERAGE_DIFF_BASE;
  if (env.GITHUB_BASE_REF) {
    const base = `origin/${env.GITHUB_BASE_REF}`;
    if (isGitRevision(base)) return base;
    throw new Error(`找不到变更行覆盖率的目标分支 ${base}`);
  }
  const before = env.GITHUB_EVENT_BEFORE;
  if (before && !/^0+$/.test(before) && isGitRevision(before)) return before;
  if (env.GITHUB_EVENT_NAME === 'push' || env.GITHUB_EVENT_NAME === 'pull_request') {
    throw new Error('变更行覆盖率缺少有效的比较基线，请检查检出历史或设置 COVERAGE_DIFF_BASE。');
  }
  return 'HEAD';
}

// 对齐 vitest.config.ts。未跟踪文件整份均为新增，直接使用 LCOV 标记的可执行行。
function included(file) {
  return (
    /^src\/.+\.tsx?$/.test(file) &&
    !file.includes('/__tests__/') &&
    !/^src\/(test|mocks|pages)\//.test(file) &&
    !/^src\/types\/(?:.*\/)?generated\.ts$/.test(file) &&
    !file.endsWith('.d.ts')
  );
}

export function changedCoverage(coverage, changedLines, untracked) {
  const rows = [];
  const missing = [];
  const files = new Set([...changedLines.keys(), ...untracked]);
  for (const file of files) {
    if (!included(file)) continue;
    const lineHits = coverage.get(file);
    if (!lineHits) {
      missing.push(file);
      continue;
    }
    const lines = changedLines.get(file) ?? lineHits.keys();
    const executableLines = [...lines].filter((line) => lineHits.has(line));
    if (executableLines.length === 0) continue;
    const covered = executableLines.filter((line) => lineHits.get(line) > 0).length;
    rows.push({ file, covered, total: executableLines.length });
  }
  return { rows, missing };
}
