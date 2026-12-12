import { useState, useEffect, useCallback } from 'react';

import { useListRequest } from 'src/hooks/use-list-request';

type Pagination = { page?: number; pageSize?: number };

// 显式查询提交一份筛选快照。翻页、重试和写入后的刷新始终使用当前快照。
export function useEventPage<P extends Pagination, T extends { total: number }>(
  load: (params: P, signal: AbortSignal) => Promise<T>,
  initial: P | null,
  initialPageSize = 50,
  errorMessage = '查询失败'
) {
  const [filters, setFilters] = useState(initial);
  const [page, setPage] = useState(0);
  const [pageSize, setSize] = useState(initialPageSize);

  const request = useCallback(
    (signal: AbortSignal) => {
      if (!filters) throw new Error('尚未提交查询条件');
      return load({ ...filters, page: page + 1, pageSize }, signal);
    },
    [filters, load, page, pageSize]
  );
  const { data, loading, error, reload } = useListRequest(request, {
    enabled: filters !== null,
    errorMessage,
  });
  const lastPage = data ? Math.max(0, Math.ceil(data.total / pageSize) - 1) : 0;
  const outOfRange = !loading && !error && data !== null && page > lastPage;
  useEffect(() => {
    if (outOfRange) setPage(lastPage);
  }, [outOfRange, lastPage]);

  const submit = (next: P | null) => {
    setFilters(next);
    setPage(0);
  };
  const setPageSize = (size: number) => {
    setPage(0);
    setSize(size);
  };

  return {
    result: filters && !outOfRange ? data : null,
    loading: filters !== null && (loading || outOfRange),
    error: filters ? error : '',
    page,
    pageSize,
    submit,
    setPage,
    setPageSize,
    reload,
  };
}
