/** 数值按指定方向排序，缺失值与非有限值始终置尾。相同值保留输入顺序。 */
export function compareNullableNumber(
  first: number | null | undefined,
  second: number | null | undefined,
  order: 'asc' | 'desc' = 'asc'
): number {
  if (first == null || !Number.isFinite(first)) return Number.isFinite(second) ? 1 : 0;
  if (second == null || !Number.isFinite(second)) return -1;
  return order === 'asc' ? first - second : second - first;
}
