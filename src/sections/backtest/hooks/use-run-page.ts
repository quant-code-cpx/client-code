import { useEffect, useCallback } from 'react';

import { useListRequest } from 'src/hooks/use-list-request';

import { invalidateBacktestLists } from 'src/api/backtest-list';

type Options = {
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  errorMessage: string;
  enabled?: boolean;
};

export function useRunPage<T extends { total: number }>(
  load: (signal: AbortSignal) => Promise<T>,
  { page, pageSize, onPageChange, errorMessage, enabled }: Options
) {
  const { data, reload, loading, error, patchData } = useListRequest(load, {
    enabled,
    errorMessage,
  });

  // 写入完成时仅发出刷新信号。查询和补页都以当前 URL 为准。
  const refresh = useCallback(() => {
    invalidateBacktestLists();
    reload();
  }, [reload]);

  useEffect(() => () => invalidateBacktestLists(), []);

  const lastPage = Math.max(0, Math.ceil((data?.total ?? 0) / pageSize) - 1);
  const correcting = data != null && !loading && !error && page > lastPage;
  useEffect(() => {
    if (correcting) onPageChange(lastPage);
  }, [correcting, lastPage, onPageChange]);

  return {
    result: data,
    displayPage: Math.min(page, lastPage),
    loading: loading || correcting,
    error,
    patchData,
    refresh,
  };
}
