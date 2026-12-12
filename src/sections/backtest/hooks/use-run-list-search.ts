import { useRef, useState, useEffect } from 'react';

// URL 保存已应用的关键词，输入框保留原文。输入空格后停顿也不能丢掉下一词之前的空格。
export function useRunListSearch(value: string, onCommit: (next: string) => void) {
  const [draft, setDraft] = useState(value);
  const submitted = useRef<string | null>(null);

  useEffect(() => {
    if (submitted.current !== value) setDraft(value);
    submitted.current = null;
  }, [value]);

  useEffect(() => {
    const next = draft.trim();
    if (next === value) return undefined;
    const timer = window.setTimeout(() => {
      submitted.current = next;
      onCommit(next);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [draft, value, onCommit]);

  return { draft, setDraft };
}
