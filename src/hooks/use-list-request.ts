import { useState, useEffect, useCallback } from 'react';

type RequestOptions = {
  errorMessage: string;
  refreshKey?: number;
  enabled?: boolean;
  keepPreviousData?: boolean;
};

type Loader<T> = (signal: AbortSignal) => Promise<T>;

type RequestState<T> = {
  load: Loader<T>;
  data: T | null;
  error: string;
  loading: boolean;
};

/** load 必须在相同查询下保持引用稳定。手动重试使用当前查询，即使从早先的写入回调触发。 */
export function useListRequest<T>(
  load: Loader<T>,
  { errorMessage, refreshKey = 0, enabled = true, keepPreviousData = false }: RequestOptions
) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<RequestState<T> | null>(null);
  const reload = useCallback(() => setAttempt((current) => current + 1), []);

  const patchData = useCallback((patch: (data: T) => T) => {
    setState((previous) =>
      previous?.data != null ? { ...previous, data: patch(previous.data) } : previous
    );
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState(null);
      return undefined;
    }

    const controller = new AbortController();
    const { signal } = controller;
    setState((previous) => ({
      load,
      data: previous && (keepPreviousData || previous.load === load) ? previous.data : null,
      error: '',
      loading: true,
    }));

    const request = async () => {
      try {
        const data = await load(signal);
        if (!signal.aborted) setState({ load, data, error: '', loading: false });
      } catch (error) {
        if (signal.aborted) return;
        const message = error instanceof Error && error.message ? error.message : errorMessage;
        setState((previous) => ({
          load,
          data: previous?.data ?? null,
          error: message,
          loading: false,
        }));
      }
    };
    void request();
    return () => controller.abort();
  }, [attempt, enabled, errorMessage, keepPreviousData, load, refreshKey]);

  const current = state?.load === load ? state : null;
  return {
    data: enabled && (current || keepPreviousData) ? (state?.data ?? null) : null,
    error: enabled && current ? current.error : '',
    loading: enabled && (!current || current.loading),
    reload,
    patchData,
  };
}
