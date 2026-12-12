import type { BacktestRunListItem } from 'src/api/backtest';

import { useRef, useState, useEffect, useCallback } from 'react';

import { usePollingFetch } from 'src/hooks/use-polling-fetch';

import { listRuns } from 'src/api/backtest';

// ----------------------------------------------------------------------

type RunningRunsState = {
  total: number;
  items: BacktestRunListItem[];
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
};

export function useRunningRunsBadge(refreshToken = 0): RunningRunsState {
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<BacktestRunListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchRuns = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const [queued, running] = await Promise.all([
        listRuns({ page: 1, pageSize: 5, status: 'QUEUED' }, signal),
        listRuns({ page: 1, pageSize: 5, status: 'RUNNING' }, signal),
      ]);
      if (signal.aborted) return;
      const merged = [...(running.items ?? []), ...(queued.items ?? [])]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 5);

      setItems(merged);
      setTotal((queued.total ?? 0) + (running.total ?? 0));
    } catch (err) {
      if (signal.aborted) return;
      setError(err instanceof Error ? err.message : '运行中任务加载失败');
      throw err;
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  const { refresh } = usePollingFetch(fetchRuns);
  const lastToken = useRef(refreshToken);
  useEffect(() => {
    if (lastToken.current !== refreshToken) {
      lastToken.current = refreshToken;
      void refresh();
    }
  }, [refresh, refreshToken]);

  return { total, items, loading, error, refresh };
}
