import {
  getAShareChartColor,
  getAShareReturnColor,
  getAShareReturnTextColor,
} from '../market-color';

describe('A 股涨跌色', () => {
  it('上涨用红色、下跌用绿色，零值与缺失保持中性', () => {
    const palette = { positive: '红', negative: '绿', muted: '灰' };
    expect(getAShareChartColor(0.003, palette)).toBe('红');
    expect(getAShareChartColor(-0.003, palette)).toBe('绿');
    expect(getAShareChartColor(0, palette)).toBe('灰');
    expect(getAShareChartColor(null, palette)).toBe('灰');
    expect(getAShareReturnColor(0.1, 'default')).toBe('error');
    expect(getAShareReturnColor(-0.1, 'default')).toBe('success');
    expect(getAShareReturnColor(0, 'default')).toBe('default');
    expect(getAShareReturnColor(null, 'inherit')).toBe('inherit');
    expect(getAShareReturnTextColor(0.1)).toBe('text.rise');
    expect(getAShareReturnTextColor(-0.1)).toBe('text.fall');
  });
});
