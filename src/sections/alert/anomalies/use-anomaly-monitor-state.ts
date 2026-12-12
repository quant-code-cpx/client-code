import type {
  AnomalyType,
  AnomalyScope,
  AnomalySortBy,
  AnomalyListQuery,
  AnomalyListResponse,
} from 'src/api/alert';

import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { useRef, useMemo, useState, useEffect, useCallback } from 'react';

import { parseListPage, parseListOption, parseListPageSize } from 'src/utils/list-params';

import { alertApi } from 'src/api/alert';
import { getSocket } from 'src/lib/socket';

import { fmtTradeDate, tradeDateToYYYYMMDD } from './anomaly-type-config';

// ----------------------------------------------------------------------

export const ANOMALY_PAGE_SIZE_OPTIONS = [20, 50, 100];

export type AnomalyFilterState = {
  /** 展示用 YYYY-MM-DD；空串表示"最新交易日" */
  tradeDate: string;
  types: AnomalyType[];
  keyword: string;
  scope: AnomalyScope;
  isNewOnly: boolean;
  multiTypeOnly: boolean;
  sortBy: AnomalySortBy;
  sortOrder: 'asc' | 'desc';
  /** 0-indexed UI 页码（API 调用时 +1） */
  pageIndex: number;
  pageSize: number;
};

const DEFAULT_FILTER: AnomalyFilterState = {
  tradeDate: '',
  types: [],
  keyword: '',
  scope: 'ALL',
  isNewOnly: false,
  multiTypeOnly: false,
  sortBy: 'strength',
  sortOrder: 'desc',
  pageIndex: 0,
  pageSize: 20,
};

const ALL_TYPES: AnomalyType[] = ['VOLUME_SURGE', 'CONSECUTIVE_LIMIT_UP', 'LARGE_NET_INFLOW'];
const SORT_BY_VALUES: AnomalySortBy[] = ['strength', 'value', 'scannedAt', 'tsCode', 'anomalyType'];

function parseFromQuery(sp: URLSearchParams): AnomalyFilterState {
  const trade = sp.get('tradeDate') ?? '';
  const tradeDate =
    trade && /^\d{4}-\d{2}-\d{2}$/.test(trade) && dayjs(trade).format('YYYY-MM-DD') === trade
      ? trade
      : '';

  const typesParam = sp.get('types') ?? '';
  const types = typesParam
    .split(',')
    .filter((t): t is AnomalyType => (ALL_TYPES as string[]).includes(t));

  const scope = parseListOption<AnomalyScope>(
    sp.get('scope'),
    ['ALL', 'WATCHLIST', 'PORTFOLIO'],
    DEFAULT_FILTER.scope
  );
  const sortBy = parseListOption(sp.get('sortBy'), SORT_BY_VALUES, DEFAULT_FILTER.sortBy);
  const sortOrder = parseListOption(
    sp.get('sortOrder'),
    ['asc', 'desc'] as const,
    DEFAULT_FILTER.sortOrder
  );
  // 旧链接 page 为零基索引，请求转换为一基后仍须是安全整数。
  const pageIndex = parseListPage(sp.get('page'), 0, Number.MAX_SAFE_INTEGER - 1);
  const pageSize = parseListPageSize(
    sp.get('pageSize'),
    ANOMALY_PAGE_SIZE_OPTIONS,
    DEFAULT_FILTER.pageSize
  );

  return {
    tradeDate,
    types,
    keyword: sp.get('keyword') ?? '',
    scope,
    isNewOnly: sp.get('isNewOnly') === '1',
    multiTypeOnly: sp.get('multiTypeOnly') === '1',
    sortBy,
    sortOrder,
    pageIndex,
    pageSize,
  };
}

function serializeToQuery(state: AnomalyFilterState): URLSearchParams {
  const sp = new URLSearchParams();
  if (state.tradeDate) sp.set('tradeDate', state.tradeDate);
  if (state.types.length > 0) sp.set('types', state.types.join(','));
  if (state.keyword) sp.set('keyword', state.keyword);
  if (state.scope !== 'ALL') sp.set('scope', state.scope);
  if (state.isNewOnly) sp.set('isNewOnly', '1');
  if (state.multiTypeOnly) sp.set('multiTypeOnly', '1');
  if (state.sortBy !== 'strength') sp.set('sortBy', state.sortBy);
  if (state.sortOrder !== 'desc') sp.set('sortOrder', state.sortOrder);
  if (state.pageIndex !== 0) sp.set('page', String(state.pageIndex));
  if (state.pageSize !== 20) sp.set('pageSize', String(state.pageSize));
  return sp;
}

function buildApiQuery(state: AnomalyFilterState): AnomalyListQuery {
  const tradeDate = tradeDateToYYYYMMDD(state.tradeDate);
  const query: AnomalyListQuery = {
    tradeDate,
    page: state.pageIndex + 1,
    pageSize: state.pageSize,
    sortBy: state.sortBy,
    sortOrder: state.sortOrder,
  };
  if (state.types.length === 1) {
    query.type = state.types[0];
    query.types = state.types;
  } else if (state.types.length > 1) {
    query.types = state.types;
  }
  if (state.keyword.trim()) query.keyword = state.keyword.trim();
  if (state.scope !== 'ALL') query.scope = state.scope;
  if (state.isNewOnly) query.isNewOnly = true;
  if (state.multiTypeOnly) query.multiTypeOnly = true;
  return query;
}

// ----------------------------------------------------------------------

export type ScanFeedback = {
  open: boolean;
  message: string;
  severity: 'success' | 'error' | 'info';
};

export type UseAnomalyMonitorState = {
  filter: AnomalyFilterState;
  data: AnomalyListResponse | null;
  loading: boolean;
  error: string;
  refetch: () => void;
  setFilter: (patch: Partial<AnomalyFilterState>) => void;
  resetFilter: () => void;
  scanFeedback: ScanFeedback;
  dismissScanFeedback: () => void;
};

export function useAnomalyMonitorState(): UseAnomalyMonitorState {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = useMemo(
    () => serializeToQuery(parseFromQuery(searchParams)).toString(),
    [searchParams]
  );
  const filter = useMemo(() => parseFromQuery(new URLSearchParams(queryKey)), [queryKey]);
  const [data, setData] = useState<AnomalyListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [scanFeedback, setScanFeedback] = useState<ScanFeedback>({
    open: false,
    message: '',
    severity: 'info',
  });
  const [reloadKey, setReloadKey] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (searchParams.toString() !== queryKey) setSearchParams(queryKey, { replace: true });
  }, [queryKey, searchParams, setSearchParams]);

  // 拉取数据
  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError('');

    const apiQuery = buildApiQuery(filter);
    alertApi
      .getAnomalies(apiQuery, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setData(res);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : '加载异动数据失败');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [filter, reloadKey]);

  // WebSocket — 扫描完成提示 + 自动刷新
  useEffect(() => {
    const socket = getSocket();
    const handler = (payload: {
      tradeDate?: string;
      totalNew?: number;
      errorSummary?: string | null;
    }) => {
      if (payload?.errorSummary) {
        setScanFeedback({
          open: true,
          severity: 'error',
          message: `异动扫描失败：${payload.errorSummary}`,
        });
      } else {
        setScanFeedback({
          open: true,
          severity: 'success',
          message: `扫描完成（${payload?.tradeDate ? fmtTradeDate(payload.tradeDate) : '最新交易日'}），新增 ${
            payload?.totalNew ?? 0
          } 条异动`,
        });
      }
      setReloadKey((k) => k + 1);
    };
    socket.on('market-anomaly-scan-completed', handler);
    return () => {
      socket.off('market-anomaly-scan-completed', handler);
    };
  }, []);

  const setFilter = useCallback(
    (patch: Partial<AnomalyFilterState>) => {
      const merged: AnomalyFilterState = { ...filter, ...patch };
      // 任何筛选维度改变（除翻页/页大小本身）都重置到第 0 页
      const resetPage =
        patch.tradeDate !== undefined ||
        patch.types !== undefined ||
        patch.keyword !== undefined ||
        patch.scope !== undefined ||
        patch.isNewOnly !== undefined ||
        patch.multiTypeOnly !== undefined ||
        patch.sortBy !== undefined ||
        patch.sortOrder !== undefined ||
        patch.pageSize !== undefined;
      setSearchParams(serializeToQuery(resetPage ? { ...merged, pageIndex: 0 } : merged), {
        replace: true,
      });
    },
    [filter, setSearchParams]
  );

  const resetFilter = useCallback(() => {
    setSearchParams(serializeToQuery({ ...DEFAULT_FILTER, tradeDate: filter.tradeDate }), {
      replace: true,
    });
  }, [filter.tradeDate, setSearchParams]);

  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);

  const dismissScanFeedback = useCallback(
    () => setScanFeedback((prev) => ({ ...prev, open: false })),
    []
  );

  return useMemo(
    () => ({
      filter,
      data,
      loading,
      error,
      refetch,
      setFilter,
      resetFilter,
      scanFeedback,
      dismissScanFeedback,
    }),
    [
      filter,
      data,
      loading,
      error,
      refetch,
      setFilter,
      resetFilter,
      scanFeedback,
      dismissScanFeedback,
    ]
  );
}
