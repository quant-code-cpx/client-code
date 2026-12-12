import type { FactorCondition } from 'src/api/factor';

import { useMemo, useState, useCallback } from 'react';

import { useAuth } from 'src/auth';

import { LOCAL_PRESET_KEY, MAX_LOCAL_PRESETS } from './screening-constants';

import type { ScreeningQueryState } from './use-screening-state';

// ----------------------------------------------------------------------

export type LocalPreset = {
  id: string;
  name: string;
  createdAt: number;
  state: Pick<
    ScreeningQueryState,
    | 'tradeDate'
    | 'universe'
    | 'conditions'
    | 'sortMode'
    | 'sortBy'
    | 'sortOrder'
    | 'tradeConstraints'
  >;
};

function readPresets(key: string | null): LocalPreset[] {
  if (!key || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is LocalPreset =>
        typeof p === 'object' &&
        p !== null &&
        typeof (p as LocalPreset).id === 'string' &&
        typeof (p as LocalPreset).name === 'string' &&
        typeof (p as LocalPreset).state === 'object'
    );
  } catch {
    return [];
  }
}

function writePresets(key: string, items: LocalPreset[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function useLocalPresets() {
  const { userProfile } = useAuth();
  const key = userProfile ? `${LOCAL_PRESET_KEY}:${userProfile.id}` : null;
  const [stored, setStored] = useState(() => ({ key, presets: readPresets(key) }));
  const presets = stored.key === key ? stored.presets : readPresets(key);

  const save = useCallback(
    (
      name: string,
      state: LocalPreset['state']
    ): { ok: boolean; reason?: string; presets: LocalPreset[] } => {
      if (!key) return { ok: false, reason: '用户资料加载后才能保存预设', presets: [] };
      const trimmed = name.trim();
      if (!trimmed) return { ok: false, reason: '请输入预设名称', presets };
      const existing = readPresets(key);
      // 同名覆盖
      const filtered = existing.filter((p) => p.name !== trimmed);
      if (filtered.length >= MAX_LOCAL_PRESETS) {
        // 删除最旧的一条
        filtered.sort((a, b) => a.createdAt - b.createdAt);
        filtered.shift();
      }
      const next: LocalPreset[] = [
        ...filtered,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: trimmed,
          createdAt: Date.now(),
          state: {
            tradeDate: state.tradeDate,
            universe: state.universe,
            conditions: state.conditions.filter((c: FactorCondition) => c.factorName),
            sortMode: state.sortMode,
            sortBy: state.sortBy,
            sortOrder: state.sortOrder,
            tradeConstraints: state.tradeConstraints,
          },
        },
      ].sort((a, b) => b.createdAt - a.createdAt);
      if (!writePresets(key, next))
        return { ok: false, reason: '无法保存本地预设，请检查浏览器存储', presets };
      setStored({ key, presets: next });
      return { ok: true, presets: next };
    },
    [key, presets]
  );

  const remove = useCallback(
    (id: string) => {
      const next = readPresets(key).filter((p) => p.id !== id);
      if (key && writePresets(key, next)) setStored({ key, presets: next });
    },
    [key]
  );

  const sorted = useMemo(() => [...presets].sort((a, b) => b.createdAt - a.createdAt), [presets]);

  return { presets: sorted, save, remove };
}
