// 录入的元金额与账本一致，最多保留四位有效小数。超出精度时提示用户，不替用户舍入。
export function parsePortfolioAmount(input: string, minimum = 0): number | null {
  const raw = input.trim();
  if (!/^(?:\d+|\d*\.\d{1,4}0*)$/.test(raw)) return null;

  const value = Number(raw);
  return Number.isFinite(value) && value >= minimum ? value : null;
}
