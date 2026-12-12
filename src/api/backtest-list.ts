import { getRunDuration } from 'src/utils/backtest-duration';

import { apiClient, tokenStorage } from './client';

import type {
  BacktestRunListItem,
  BacktestRunListQuery,
  WalkForwardRunSummary,
  BacktestRunListResponse,
  WalkForwardRunListQuery,
  WalkForwardRunListResponse,
} from './backtest';

type Page<T> = { items: T[]; total: number; page: number; pageSize: number };
type Pagination = { page?: number; pageSize?: number };
type Snapshot<T> = { key: string; expiresAt: number; items: T[] };
type ListStore<T> = { version: number; snapshot?: Snapshot<T> };

const runs: ListStore<BacktestRunListItem> = { version: 0 };
const walkForward: ListStore<WalkForwardRunSummary> = { version: 0 };
const SNAPSHOT_TTL_MS = 15_000;
const MAX_PAGES = 1000;
const BATCH_SIZE = 100;

// 每个列表只保存一份完整的内存快照。写入、实时更新和显式刷新使在途旧请求也不能重新填充快照。
export function invalidateBacktestLists() {
  for (const store of [runs, walkForward]) {
    store.version += 1;
    store.snapshot = undefined;
  }
}

type LocalQuery<T> = {
  loadPage: (pagination: Pagination) => Promise<Page<T>>;
  filters: object;
  select: (row: T) => number | null | undefined;
  direction: 'asc' | 'desc';
  include?: (row: T) => boolean;
  id: (row: T) => string;
};

// 服务端只能按创建时间倒序分页。额外筛选或排序需要完整匹配集，翻页和改变页长只重新切片。
async function sortedPage<T>(
  store: ListStore<T>,
  { page = 1, pageSize = 20 }: Pagination,
  { loadPage, filters, select, direction, include, id }: LocalQuery<T>,
  signal?: AbortSignal
): Promise<Page<T>> {
  signal?.throwIfAborted();
  const session = tokenStorage.getSessionEpoch();
  const key = JSON.stringify([session, tokenStorage.getEpoch(), filters]);
  const slice = (items: T[]) => ({
    page,
    pageSize,
    total: items.length,
    items: items.slice((page - 1) * pageSize, page * pageSize).map((item) => ({ ...item })),
  });
  const cached = store.snapshot;
  if (cached?.key === key && cached.expiresAt > Date.now()) return slice(cached.items);

  const version = ++store.version;
  store.snapshot = undefined;
  const items: T[] = [];
  const seen = new Set<string>();
  let count: number | undefined;
  for (let index = 1; index <= MAX_PAGES; index += 1) {
    const result = await loadPage({ page: index, pageSize: BATCH_SIZE });
    signal?.throwIfAborted();
    if (session !== tokenStorage.getSessionEpoch()) throw new Error('登录状态已变化，请重新查询');
    count ??= result.total;
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('任务总数无效，请刷新后重试');
    if (count > MAX_PAGES * BATCH_SIZE) throw new Error('任务数量超出分页范围，请缩小筛选范围');
    if (result.total !== count || (count > 0 && !result.items.length))
      throw new Error('任务列表已变化，请刷新后重试');
    for (const row of result.items) {
      const rowId = id(row);
      if (!rowId || seen.has(rowId)) throw new Error('任务列表已变化，请刷新后重试');
      seen.add(rowId);
      if (!include || include(row)) items.push(row);
    }
    if (seen.size >= count) break;
  }
  if (seen.size !== count) throw new Error('任务列表未完整加载，请重试');
  items.sort((a, b) => {
    const left = select(a);
    const right = select(b);
    const missing = Number(!Number.isFinite(left)) - Number(!Number.isFinite(right));
    if (missing) return missing;
    if (left != null && right != null && Number.isFinite(left) && left !== right) {
      return direction === 'asc' ? left - right : right - left;
    }
    return id(a).localeCompare(id(b));
  });
  if (store.version === version) {
    store.snapshot = { key, items, expiresAt: Date.now() + SNAPSHOT_TTL_MS };
  }
  return slice(items);
}

export function listRuns(query: BacktestRunListQuery, signal?: AbortSignal) {
  const { sort = 'createdAt', order = 'desc', ...body } = query;
  const loadPage = (pagination: Pagination) =>
    apiClient.post<BacktestRunListResponse>(
      '/api/backtests/runs/list',
      { ...body, ...pagination },
      ...(signal ? [signal] : [])
    );
  if (sort === 'createdAt' && order === 'desc') return loadPage({});
  const { page, pageSize, ...filters } = body;
  const sampledAt = Date.now();
  return sortedPage(
    runs,
    { page, pageSize },
    {
      loadPage,
      filters: { ...filters, sort, order },
      select: (row) => {
        if (sort === 'createdAt') return Date.parse(row.createdAt);
        return sort === 'durationSeconds' ? getRunDuration(row, sampledAt) : row[sort];
      },
      direction: order,
      id: (row) => row.runId,
    },
    signal
  );
}

export function listWalkForwardRuns(
  query: WalkForwardRunListQuery,
  signal?: AbortSignal
): Promise<WalkForwardRunListResponse> {
  const loadPage = (pagination: Pagination) =>
    apiClient.post<WalkForwardRunListResponse>(
      '/api/backtests/walk-forward/runs/list',
      pagination,
      ...(signal ? [signal] : [])
    );
  const {
    page,
    pageSize,
    statuses = [],
    strategyTypes = [],
    sortBy = 'createdAt',
    sortDir = 'desc',
  } = query;
  const keyword = query.q?.trim().toLowerCase();
  if (
    !keyword &&
    !statuses.length &&
    !strategyTypes.length &&
    sortBy === 'createdAt' &&
    sortDir === 'desc'
  ) {
    return loadPage({ page, pageSize });
  }
  return sortedPage(
    walkForward,
    { page, pageSize },
    {
      loadPage,
      filters: { keyword, statuses, strategyTypes, sortBy, sortDir },
      select: (row) => (sortBy === 'createdAt' ? Date.parse(row.createdAt) : row[sortBy]),
      direction: sortDir,
      include: (row) =>
        (!keyword ||
          row.wfRunId.toLowerCase().includes(keyword) ||
          !!row.name?.toLowerCase().includes(keyword)) &&
        (!statuses.length || statuses.includes(row.status)) &&
        (!strategyTypes.length || strategyTypes.includes(row.baseStrategyType)),
      id: (row) => row.wfRunId,
    },
    signal
  );
}
