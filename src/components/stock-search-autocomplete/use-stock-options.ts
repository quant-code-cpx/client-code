import type { StockSearchItem } from 'src/api/stock';

import { useRef, useState, useEffect, useCallback } from 'react';

import { searchStocks } from 'src/api/stock';

export type StockOptionsLoader = (keyword: string) => Promise<{ items: StockSearchItem[] }>;

const listedStocks: StockOptionsLoader = (keyword) => searchStocks({ keyword, limit: 20 });

/** 候选与当前关键词严格对应，已选值由表单另行维护。 */
export function useStockOptions(load: StockOptionsLoader = listedStocks) {
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<StockSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sequence = useRef(0);

  const invalidate = useCallback(() => {
    sequence.current += 1;
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);
  useEffect(() => invalidate, [invalidate]);

  const search = useCallback(
    (text: string, delay = 300) => {
      invalidate();
      const id = sequence.current;
      const keyword = text.trim();
      setInput(text);
      setOptions([]);
      setFailed(false);
      setLoading(Boolean(keyword));
      if (!keyword) return;
      timer.current = setTimeout(async () => {
        try {
          const result = await load(keyword);
          if (id === sequence.current) setOptions(result.items);
        } catch {
          if (id === sequence.current) setFailed(true);
        } finally {
          if (id === sequence.current) setLoading(false);
        }
      }, delay);
    },
    [invalidate, load]
  );

  return { input, options, loading, failed, search, retry: () => search(input, 0) };
}
