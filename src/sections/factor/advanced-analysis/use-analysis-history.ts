import { useState, useCallback } from 'react';

import { useAuth } from 'src/auth';

import { HISTORY_MAX, HISTORY_STORAGE_KEY } from './constants';

// ----------------------------------------------------------------------
// 高级分析运行历史（localStorage 兜底；BE-6 上线后切换为远端）
// ----------------------------------------------------------------------

export type AnalysisRunType = 'orthogonalize' | 'fama-macbeth' | 'optimization';

export type AnalysisHistoryItem = {
  id: string;
  type: AnalysisRunType;
  /** 该面板的请求 JSON（任意类型，仅用于回填参数） */
  request: unknown;
  /** 关键摘要（如显著因子数 / 平均 R² / Sharpe / 权重 Top） */
  summary: string;
  status: 'success' | 'error';
  errorMessage?: string;
  elapsedMs: number | null;
  createdAt: number;
};

function loadHistory(key: string | null): AnalysisHistoryItem[] {
  if (!key || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is AnalysisHistoryItem => x && typeof x === 'object');
  } catch {
    return [];
  }
}

function saveHistory(key: string, items: AnalysisHistoryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items.slice(0, HISTORY_MAX)));
  } catch {
    // localStorage 满 / 隐身模式 → 静默失败
  }
}

export function useAnalysisHistory() {
  const { userProfile } = useAuth();
  // 旧版键中的记录无法判定所有者，不将其归给当前登录者。
  const key = userProfile ? `${HISTORY_STORAGE_KEY}:${userProfile.id}` : null;
  const [history, setHistory] = useState(() => ({ key, items: loadHistory(key) }));
  const items = history.key === key ? history.items : loadHistory(key);

  const update = useCallback(
    (transform: (prev: AnalysisHistoryItem[]) => AnalysisHistoryItem[]) => {
      if (!key) return;
      const next = transform(loadHistory(key));
      saveHistory(key, next);
      setHistory({ key, items: next });
    },
    [key]
  );

  const add = useCallback(
    (entry: Omit<AnalysisHistoryItem, 'id' | 'createdAt'>) => {
      update((prev) =>
        [
          {
            ...entry,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            createdAt: Date.now(),
          },
          ...prev,
        ].slice(0, HISTORY_MAX)
      );
    },
    [update]
  );

  const clear = useCallback(() => update(() => []), [update]);
  const remove = useCallback(
    (id: string) => {
      update((prev) => prev.filter((item) => item.id !== id));
    },
    [update]
  );

  return { items, add, clear, remove };
}
