/** 只接受十进制正整数，页面负责把 URL 页码换算为控件索引。 */
export function parseListPage(raw: string | null, fallback = 1, max = Number.MAX_SAFE_INTEGER) {
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const page = Number(raw);
  return Number.isSafeInteger(page) && page >= 1 && page <= max ? page : fallback;
}

export function parseListPageSize(
  raw: string | null,
  allowed: readonly number[],
  fallback: number
) {
  const size = parseListPage(raw, fallback);
  return allowed.includes(size) ? size : fallback;
}

export function parseListOption<T extends string>(
  raw: string | null,
  allowed: readonly T[],
  fallback: T
): T {
  return allowed.find((option) => option === raw) ?? fallback;
}
