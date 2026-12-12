export const formatQuota = (value: number | null | undefined): string => {
  if (value === -1) return '不限';
  if (value === null || value === undefined) return '—';
  return String(value);
};
