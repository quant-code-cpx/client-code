import type { SetStateAction } from 'react';

import { useMemo, useState, useEffect, useCallback } from 'react';

import { agentDraftKey } from 'src/utils/agent-draft-storage';

import { useAuth } from 'src/auth/context';

import type { ComposerDraft } from '../state/agent-state.types';

const DRAFT_SCHEMA_VERSION = 1;

type DraftValue = { value: string; recovered: boolean; revision?: string };
const EMPTY_DRAFT: DraftValue = { value: '', recovered: false };

function readDraft(key: string | null): DraftValue {
  if (!key || typeof window === 'undefined') return EMPTY_DRAFT;
  const raw = window.sessionStorage.getItem(key);
  if (!raw) return EMPTY_DRAFT;

  try {
    const draft = JSON.parse(raw) as Partial<ComposerDraft>;
    if (draft.schemaVersion !== DRAFT_SCHEMA_VERSION || typeof draft.value !== 'string') {
      window.sessionStorage.removeItem(key);
      return EMPTY_DRAFT;
    }
    return { value: draft.value, recovered: draft.value.length > 0, revision: draft.revision };
  } catch {
    window.sessionStorage.removeItem(key);
    return EMPTY_DRAFT;
  }
}

export function useComposerDraft(scopeKey: string) {
  const { userProfile } = useAuth();
  const storageKey = useMemo(
    () => (userProfile ? agentDraftKey(userProfile.id, scopeKey) : null),
    [scopeKey, userProfile]
  );
  const [draftState, setDraftState] = useState(() => ({ storageKey, ...readDraft(storageKey) }));
  const visibleDraft = useMemo(
    () =>
      draftState.storageKey === storageKey ? draftState : { storageKey, ...readDraft(storageKey) },
    [draftState, storageKey]
  );

  useEffect(() => {
    setDraftState((current) =>
      current.storageKey === storageKey ? current : { storageKey, ...readDraft(storageKey) }
    );
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || draftState.storageKey !== storageKey || typeof window === 'undefined') {
      return;
    }
    if (draftState.value.length === 0) {
      window.sessionStorage.removeItem(storageKey);
      return;
    }
    const draft: ComposerDraft = {
      schemaVersion: DRAFT_SCHEMA_VERSION,
      value: draftState.value,
      revision: draftState.revision,
      updatedAt: new Date().toISOString(),
    };
    window.sessionStorage.setItem(storageKey, JSON.stringify(draft));
  }, [draftState, storageKey]);

  const setValue = useCallback(
    (nextValue: SetStateAction<string>) => {
      const revision = crypto.randomUUID();
      setDraftState((current) => {
        const base = current.storageKey === storageKey ? current : visibleDraft;
        return {
          ...base,
          storageKey,
          revision,
          value: typeof nextValue === 'function' ? nextValue(base.value) : nextValue,
        };
      });
    },
    [storageKey, visibleDraft]
  );

  // 回执持有提交时的键和修订号。即使用户再次输入相同文字，也保留后一次编辑。
  const { revision } = visibleDraft;
  const clear = useCallback(() => {
    setDraftState((current) =>
      current.storageKey === storageKey && current.revision === revision
        ? { storageKey, ...EMPTY_DRAFT }
        : current
    );
    if (storageKey && readDraft(storageKey).revision === revision) {
      window.sessionStorage.removeItem(storageKey);
    }
  }, [storageKey, revision]);

  return { value: visibleDraft.value, setValue, clear, recovered: visibleDraft.recovered };
}
