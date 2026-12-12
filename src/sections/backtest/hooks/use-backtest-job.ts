import { useRef, useEffect } from 'react';

import { getSocket } from 'src/lib/socket';

// ----------------------------------------------------------------------

export type BacktestProgressEvent = {
  jobId: string;
  progress: number;
  step: string;
  stage?: 'PARAM_SEARCH' | 'IS_FIT' | 'OOS_EVAL' | 'AGGREGATE';
  windowIndex?: number;
  completedWindows?: number;
  windowCount?: number;
  etaSeconds?: number;
};

export type BacktestCompletedEvent = {
  jobId: string;
  runId: string;
  completedAt?: string;
};

export type BacktestFailedEvent = {
  jobId: string;
  reason: string;
};

interface UseBacktestJobOptions {
  onReconnect?: () => void;
  onProgress?: (evt: BacktestProgressEvent) => void;
  onCompleted?: (evt: BacktestCompletedEvent) => void;
  onFailed?: (evt: BacktestFailedEvent) => void;
}

export function useBacktestJob(
  jobId: string | null | undefined,
  options: UseBacktestJobOptions = {}
) {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    if (!jobId) return undefined;

    const socket = getSocket();
    let subscribed = false;
    const subscribe = () => {
      socket.emit('subscribe_backtest', { jobId });
      if (subscribed) optionsRef.current.onReconnect?.();
      subscribed = true;
    };

    const handleProgress = (
      evt: BacktestProgressEvent | { jobId: string; progress: number; state: string }
    ) => {
      if (evt.jobId !== jobId) return;
      optionsRef.current.onProgress?.(
        'state' in evt ? { jobId, progress: evt.progress, step: evt.state } : evt
      );
    };

    const handleCompleted = (
      evt: BacktestCompletedEvent | { jobId: string; result: Omit<BacktestCompletedEvent, 'jobId'> }
    ) => {
      if (evt.jobId !== jobId) return;
      optionsRef.current.onCompleted?.('result' in evt ? { jobId, ...evt.result } : evt);
    };

    const handleFailed = (evt: BacktestFailedEvent) => {
      if (evt.jobId !== jobId) return;
      optionsRef.current.onFailed?.(evt);
    };

    socket.on('backtest_progress', handleProgress);
    socket.on('backtest_completed', handleCompleted);
    socket.on('backtest_failed', handleFailed);

    socket.on('connect', subscribe);
    if (socket.connected) subscribe();
    socket.connect();
    return () => {
      socket.off('connect', subscribe);
      if (socket.connected) socket.emit('unsubscribe_backtest', { jobId });
      socket.off('backtest_progress', handleProgress);
      socket.off('backtest_completed', handleCompleted);
      socket.off('backtest_failed', handleFailed);
    };
  }, [jobId]);
}
