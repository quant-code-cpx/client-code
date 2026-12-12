import type { Watchlist } from 'src/api/watchlist';

import { useState, useEffect } from 'react';

import { getWatchlists } from 'src/api/watchlist';

export function useWatchlistGroups() {
  const [groups, setGroups] = useState<Watchlist[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    setLoading(true);
    setGroups([]);
    getWatchlists()
      .then((lists) => {
        if (active) setGroups(lists);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : '加载自选股失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  return { groups, loading, error, retry: () => setAttempt((n) => n + 1) };
}
