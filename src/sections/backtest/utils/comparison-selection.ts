export const MIN_COMPARISON_RUNS = 2;
export const MAX_COMPARISON_RUNS = 10;

export function canCompareCount(count: number) {
  return count >= MIN_COMPARISON_RUNS && count <= MAX_COMPARISON_RUNS;
}

export const COMPARISON_COUNT_HINT = `请选择 ${MIN_COMPARISON_RUNS} 至 ${MAX_COMPARISON_RUNS} 条回测任务`;

export function isComparisonSelection(ids: unknown): ids is string[] {
  return (
    Array.isArray(ids) &&
    canCompareCount(ids.length) &&
    ids.every((id) => typeof id === 'string' && id.trim() !== '') &&
    new Set(ids).size === ids.length
  );
}
