import { useRef, useState, useEffect } from 'react';

import { getScanJob, scanSignalsAsync } from 'src/api/event-study';

import { scanJobNotice } from './scan-job-state';

import type { ScanNotice } from './scan-job-state';

const POLL_INTERVAL_MS = 1500;

export function useSignalScan(onCompleted: () => void) {
  const [jobId, setJobId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<ScanNotice | null>(null);
  const [open, setOpen] = useState(false);
  const [queryError, setQueryError] = useState('');
  const submittingRef = useRef(false);

  useEffect(
    () => () => {
      submittingRef.current = false;
    },
    []
  );

  // 提交只发生一次。查询中断时保留原任务 ID，重试无需再提交任务。
  const start = async () => {
    if (submittingRef.current || jobId) return;
    submittingRef.current = true;
    setSubmitting(true);
    setNotice({ title: '正在提交扫描任务', indeterminate: true });
    setOpen(true);
    try {
      const job = await scanSignalsAsync();
      if (!submittingRef.current) return;
      setJobId(job.jobId);
      setNotice({ title: '扫描任务排队中', indeterminate: true });
    } catch (error) {
      if (!submittingRef.current) return;
      setNotice({
        title: '扫描启动失败',
        message: error instanceof Error ? error.message : '请稍后重试',
      });
      setOpen(true);
    } finally {
      if (submittingRef.current) setSubmitting(false);
      submittingRef.current = false;
    }
  };

  useEffect(() => {
    if (!jobId || queryError) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const job = await getScanJob(jobId, signal);
        if (signal.aborted) return;
        const next = scanJobNotice(job);
        if (job.status === 'UNKNOWN') {
          setQueryError(next.message || next.title);
          setOpen(false);
          return;
        }
        setNotice(next);
        if (job.status === 'COMPLETED' || job.status === 'FAILED') {
          setJobId(null);
          setOpen(true);
          if (job.status === 'COMPLETED') onCompleted();
          return;
        }
        timer = window.setTimeout(poll, POLL_INTERVAL_MS);
      } catch (error) {
        if (signal.aborted) return;
        setOpen(false);
        setQueryError(error instanceof Error && error.message ? error.message : '无法获取任务状态');
      }
    };
    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [jobId, onCompleted, queryError]);

  return {
    busy: submitting || jobId !== null,
    start,
    open,
    notice,
    dismiss: () => setOpen(false),
    queryError,
    retry: () => {
      setNotice({ title: '正在查询扫描进度', indeterminate: true });
      setOpen(true);
      setQueryError('');
    },
    stopTracking: () => {
      setJobId(null);
      setQueryError('');
    },
  };
}
