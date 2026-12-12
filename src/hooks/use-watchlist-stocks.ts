import type { WatchlistStock } from 'src/api/watchlist';

import { useState, useEffect, useCallback } from 'react';

import { getWatchlistStocks } from 'src/api/watchlist';

const EMPTY_STOCKS: WatchlistStock[] = [];

/** 仅暴露当前分组、当前刷新轮次的已完成结果，切组和重试时同步失效。 */
export function useWatchlistStocks(watchlistId: number | null) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    id: number;
    revision: number;
    stocks: WatchlistStock[];
    error: string;
  } | null>(null);
  const reload = useCallback(() => setRevision((r) => r + 1), []);
  useEffect(() => {
    let active = true;
    setResult(null);
    if (watchlistId !== null) {
      const id = watchlistId;
      getWatchlistStocks(id)
        .then(({ stocks }) => {
          if (active) setResult({ id, revision, stocks, error: '' });
        })
        .catch((err: unknown) => {
          if (active)
            setResult({
              id,
              revision,
              stocks: EMPTY_STOCKS,
              error: err instanceof Error ? err.message : '加载股票失败',
            });
        });
    }
    return () => {
      active = false;
    };
  }, [watchlistId, revision]);

  const updateStocks = useCallback(
    (apply: (stocks: WatchlistStock[]) => WatchlistStock[]) => {
      setResult((previous) =>
        previous?.id === watchlistId && previous.revision === revision
          ? { ...previous, stocks: apply(previous.stocks) }
          : previous
      );
    },
    [watchlistId, revision]
  );
  const current = result?.id === watchlistId && result.revision === revision ? result : null;
  return {
    stocks: current?.stocks ?? EMPTY_STOCKS,
    loading: watchlistId !== null && !current,
    error: current?.error ?? '',
    reload,
    updateStocks,
  };
}
