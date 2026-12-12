export function getAShareReturnColor<TNeutral extends string>(
  value: number | null | undefined,
  neutral: TNeutral
): 'error' | 'success' | TNeutral {
  if (value == null || !Number.isFinite(value) || value === 0) return neutral;
  return value > 0 ? 'error' : 'success';
}

export function getAShareReturnTextColor(
  value: number | null | undefined
): 'text.rise' | 'text.fall' | 'text.secondary' {
  const color = getAShareReturnColor(value, 'text.secondary');
  if (color === 'error') return 'text.rise';
  if (color === 'success') return 'text.fall';
  return color;
}

export function getAShareChartColor(
  value: number | null | undefined,
  palette: { positive: string; negative: string; muted: string }
): string {
  const tone = getAShareReturnColor(value, 'neutral');
  return tone === 'error'
    ? palette.positive
    : tone === 'success'
      ? palette.negative
      : palette.muted;
}
