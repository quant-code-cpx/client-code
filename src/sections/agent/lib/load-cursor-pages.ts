type CursorPage<T> = { items: T[]; nextCursor?: string | null };

export async function loadCursorPages<T>(
  fetchPage: (cursor: string | null) => Promise<CursorPage<T>>,
  getId: (item: T) => string,
  signal: AbortSignal
): Promise<T[]> {
  const items = new Map<string, T>();
  const seen = new Set<string>();
  let cursor: string | null = null;
  do {
    signal.throwIfAborted();
    const result = await fetchPage(cursor);
    signal.throwIfAborted();
    for (const item of result.items) items.set(getId(item), item);
    cursor = result.nextCursor ?? null;
    if (cursor !== null) {
      if (!cursor || seen.has(cursor)) throw new Error('分页游标异常，请刷新后重试');
      seen.add(cursor);
    }
  } while (cursor !== null);
  return [...items.values()];
}
