import { useRef, useState, useEffect } from 'react';

type HistoryState<Item, Cursor> = {
  runId: string | null;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  partial: boolean;
  items: Item[];
  cursor: Cursor | null;
};

type HistorySource<Item, Cursor> = {
  initial: Cursor;
  error: string;
  read: (
    runId: string,
    cursor: Cursor,
    signal: AbortSignal
  ) => Promise<{ items: Item[]; next: Cursor | null }>;
  collect: (initial: Item[]) => { append: (items: Item[]) => boolean; snapshot: () => Item[] };
  advances?: (current: Cursor, next: Cursor) => boolean;
};

function initialState<Item, Cursor>(runId: string | null): HistoryState<Item, Cursor> {
  return {
    runId,
    items: [],
    cursor: null,
    loaded: false,
    loading: false,
    error: null,
    partial: false,
  };
}

/** 事件和工具历史共享生命周期；游标和记录的合并规则由各自的协议定义。 */
export function useRunHistory<Item, Cursor>(
  source: HistorySource<Item, Cursor>,
  runId: string | null | undefined,
  statusVersion: number | null | undefined,
  enabled: boolean
) {
  const [state, setState] = useState(() => initialState<Item, Cursor>(runId ?? null));
  const cacheRef = useRef({
    runId: null as string | null,
    completed: null as string | null,
    items: [] as Item[],
  });
  useEffect(() => {
    const cache = cacheRef.current;
    if (cache.runId !== (runId ?? null)) {
      cache.runId = runId ?? null;
      cache.completed = null;
      cache.items = [];
      setState(initialState(cache.runId));
    }
    if (!enabled || !runId) {
      setState((current) => (current.loading ? { ...current, loading: false } : current));
      return undefined;
    }
    const key = String(statusVersion ?? 'unknown');
    if (cache.completed === key) return undefined;
    cache.completed = null;
    const controller = new AbortController();
    setState((current) => ({
      ...current,
      loaded: false,
      loading: true,
      error: null,
      partial: false,
    }));
    const collector = source.collect(cache.items);
    const seen = new Set<Cursor>();
    let cursor = source.initial;
    function publish(
      next: Cursor | null,
      loading: boolean,
      partial: boolean,
      error: string | null = null
    ) {
      const items = collector.snapshot();
      cache.items = items;
      setState({
        runId: runId ?? null,
        items,
        cursor: next,
        loading,
        loaded: !loading,
        error,
        partial: partial || Boolean(error && items.length),
      });
    }
    void (async () => {
      try {
        while (!controller.signal.aborted) {
          const page = await source.read(runId, cursor, controller.signal);
          if (controller.signal.aborted) return;
          const changed = collector.append(page.items);
          const { next } = page;
          if (next === null || seen.has(next) || source.advances?.(cursor, next) === false) {
            cache.completed = key;
            publish(next, false, next !== null);
            return;
          }
          if (changed) publish(next, true, false);
          seen.add(next);
          cursor = next;
        }
      } catch (error) {
        if (!controller.signal.aborted)
          publish(
            cursor === source.initial ? null : cursor,
            false,
            false,
            error instanceof Error ? error.message : source.error
          );
      }
    })();
    return () => controller.abort();
  }, [enabled, runId, source, statusVersion]);

  return state.runId === (runId ?? null) ? state : initialState<Item, Cursor>(runId ?? null);
}

export type { HistorySource };
