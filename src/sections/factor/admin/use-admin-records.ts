import { useState, useEffect } from 'react';

export function useAdminRecords<T>(load: () => Promise<T>) {
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setError('');
    setData(null);
    load()
      .then((next) => {
        if (live) setData(next);
      })
      .catch((err) => {
        if (!live) return;
        setError(
          err?.status === 403
            ? '没有访问因子管理记录的权限'
            : err instanceof Error
              ? err.message
              : '加载失败，请重试'
        );
      });
    return () => {
      live = false;
    };
  }, [load, revision]);
  return { data, error, refresh: () => setRevision((i) => i + 1) };
}

export function formatAdminTime(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(value))
    .split('/')
    .join('-');
}
