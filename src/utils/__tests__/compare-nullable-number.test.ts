import { compareNullableNumber } from '../compare-nullable-number';

it.each(['asc', 'desc'] as const)(
  '可空数字 %s 排序保留真实负数与零，同值稳定，缺失置尾',
  (order) => {
    const values = [null, 0, -8, 0, NaN, 12, undefined, Infinity];
    const sorted = values
      .map((value, index) => ({ value, index }))
      .sort((a, b) => compareNullableNumber(a.value, b.value, order));
    const expected = order === 'asc' ? [2, 1, 3, 5] : [5, 1, 3, 2];
    expect(sorted.map(({ index }) => index)).toEqual([...expected, 0, 4, 6, 7]);
  }
);
