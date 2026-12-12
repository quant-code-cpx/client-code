import { useState, useEffect } from 'react';

import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';

type Loader<T> = (signal: AbortSignal) => Promise<T>;
type Snapshot<T> = {
  load: Loader<T>;
  attempt: number;
  data: T | null;
  error?: string;
};

// load 由各页签按股票代码与查询参数 memoize，切换查询时同步隐藏旧数据。
export function useAnalysisRequest<T>(load: Loader<T> | null, fallbackMessage: string) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Snapshot<T> | null>(null);
  useEffect(() => {
    if (!load) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    const run = async () => {
      try {
        const data = await load(signal);
        if (!signal.aborted) setResult({ load, attempt, data });
      } catch (err) {
        if (!signal.aborted)
          setResult({
            load,
            attempt,
            data: null,
            error: err instanceof Error && err.message ? err.message : fallbackMessage,
          });
      }
    };
    void run();
    return () => controller.abort();
  }, [load, attempt, fallbackMessage]);

  if (!load) return { data: null, placeholder: null };
  if (result?.load !== load || result.attempt !== attempt) {
    return {
      data: null,
      placeholder: (
        <Stack spacing={2} role="status" aria-label="正在加载分析数据">
          <Skeleton variant="rectangular" height={60} sx={{ borderRadius: 1.5 }} />
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} variant="rectangular" height={300} sx={{ borderRadius: 1.5 }} />
          ))}
        </Stack>
      ),
    };
  }
  if (result.error) {
    return {
      data: null,
      placeholder: (
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => setAttempt((current) => current + 1)}
            >
              重试
            </Button>
          }
        >
          {result.error}
        </Alert>
      ),
    };
  }
  return {
    data: result.data,
    placeholder: result.data == null ? <Alert severity="info">暂无分析数据</Alert> : null,
  };
}
