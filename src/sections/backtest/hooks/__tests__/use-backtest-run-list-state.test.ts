import { it, expect, describe } from 'vitest';

import {
  toRunListQuery,
  parseRunListState,
  isInvalidDateRange,
  serializeRunListState,
  countActiveRunFilters,
} from '../use-backtest-run-list-state';

// ----------------------------------------------------------------------

describe('backtest run list URL state', () => {
  it('keeps default URL clean so shared links stay readable', () => {
    const state = parseRunListState(new URLSearchParams(''));
    const params = serializeRunListState(state);

    expect(params.toString()).toBe('');
    expect(toRunListQuery(state)).toEqual({ page: 1, pageSize: 20, archived: false });
  });

  it('serializes business filters to backend body fields without query-string-only state', () => {
    const state = parseRunListState(
      new URLSearchParams(
        'status=FAILED&strategyType=FACTOR_RANKING&keyword=alpha&start=2026-04-01&end=2026-05-01&archived=all&tagIds=t1,t2&page=3&pageSize=50&sort=sharpeRatio&order=asc'
      )
    );

    expect(toRunListQuery(state)).toEqual({
      page: 3,
      pageSize: 50,
      status: 'FAILED',
      strategyType: 'FACTOR_RANKING',
      keyword: 'alpha',
      createdStart: '2026-04-01T00:00:00.000+08:00',
      createdEnd: '2026-05-01T23:59:59.999+08:00',
      archived: undefined,
      sort: 'sharpeRatio',
      order: 'asc',
    });
  });

  it('忽略旧链接中仅对比支持的部分完成状态', () => {
    expect(
      toRunListQuery(parseRunListState(new URLSearchParams('status=PARTIAL'))).status
    ).toBeUndefined();
  });

  it.each(['0.5', '1.5', '-2', '0', 'abc', 'Infinity', '1001'])(
    '拒绝越界或非整数的 URL 分页参数 %s',
    (raw) => {
      const state = parseRunListState(
        new URLSearchParams({
          page: raw,
          pageSize: raw,
          sort: 'unknown',
          status: '???',
          strategyType: 'BAD',
          start: '2026-02-30',
        })
      );
      expect(toRunListQuery(state)).toEqual({ page: 1, pageSize: 20, archived: false });
      expect(serializeRunListState(state).toString()).toBe('');
    }
  );

  it('保留合法旧页长与完整日期和可用策略类型', () => {
    const state = parseRunListState(
      new URLSearchParams(
        'page=1000&pageSize=100&start=20260201&strategyType=FACTOR_SCREENING_ROTATION'
      )
    );
    expect(toRunListQuery(state)).toMatchObject({
      page: 1000,
      pageSize: 100,
      createdStart: '2026-02-01T00:00:00.000+08:00',
      strategyType: 'FACTOR_SCREENING_ROTATION',
    });
  });

  it('detects invalid date ranges before the list request is sent', () => {
    const state = parseRunListState(new URLSearchParams('start=2026-05-02&end=2026-04-30'));

    expect(isInvalidDateRange(state.filter)).toBe(true);
  });

  it('counts active filters from the user visible controls', () => {
    const state = parseRunListState(
      new URLSearchParams('status=RUNNING&keyword=ma&archived=archived&tagIds=t1')
    );

    expect(countActiveRunFilters(state.filter)).toBe(3);
  });
});
