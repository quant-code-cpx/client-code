import {
  fWanYi,
  fNumber,
  fPctChg,
  fPercent,
  yuanToYi,
  fWanYuan,
  fCurrency,
  fQianYuan,
  fFlowAxisYi,
  fRatePercent,
  fSignedFlowYi,
  fRatioPercent,
  fShortenNumber,
} from '../format-number';

// ----------------------------------------------------------------------

describe('format-number', () => {
  it('资金刻度保留非零的小额流向，省略冗余小数', () => {
    expect(fFlowAxisYi(-0.003)).toBe('-30万');
    expect(fFlowAxisYi(0.003)).toBe('30万');
    expect(fFlowAxisYi(0)).toBe('0亿');
    expect(fFlowAxisYi(1.2)).toBe('1.2亿');
  });

  it.each([
    [300_000, '+30.00万'],
    [-300_000, '-30.00万'],
    [1_000_000, '+0.01亿'],
    [-1_000_000, '-0.01亿'],
    [10_000, '+1.00万'],
    [-10_000, '-1.00万'],
    [-35, '-35.00元'],
    [0, '0.00亿'],
    [null, '—'],
    [NaN, '—'],
  ] as const)('资金金额 %s 元仅在展示时舍入并保留方向', (value, label) => {
    const yi = yuanToYi(value);
    if (value == null || !Number.isFinite(value)) expect(yi).toBeNull();
    else expect(yi).toBe(value / 100_000_000);
    expect(fSignedFlowYi(yi)).toBe(label);
  });

  // ---------- fNumber ----------
  describe('fNumber', () => {
    it('formats integer with comma separators', () => {
      expect(fNumber(1234567)).toBe('1,234,567');
    });

    it('formats decimal with max 2 fraction digits', () => {
      expect(fNumber(1234.567)).toBe('1,234.57');
    });

    it('returns empty string for null / undefined / NaN', () => {
      expect(fNumber(null)).toBe('');
      expect(fNumber(undefined)).toBe('');
      expect(fNumber(NaN)).toBe('');
    });

    it('formats string input', () => {
      expect(fNumber('9999')).toBe('9,999');
    });

    it('handles Infinity', () => {
      expect(fNumber(Infinity)).toBe('∞');
    });

    it('formats zero', () => {
      expect(fNumber(0)).toBe('0');
    });
  });

  // ---------- fCurrency ----------
  describe('fCurrency', () => {
    it('formats as CNY currency', () => {
      expect(fCurrency(9999)).toBe('¥9,999');
    });

    it('returns empty string for null', () => {
      expect(fCurrency(null)).toBe('');
    });
  });

  // ---------- fPercent ----------
  describe('fPercent', () => {
    it('formats 85 as 85%', () => {
      expect(fPercent(85)).toBe('85%');
    });

    it('formats 0.5 as 0.5%', () => {
      expect(fPercent(0.5)).toBe('0.5%');
    });

    it('returns empty string for null', () => {
      expect(fPercent(null)).toBe('');
    });
  });

  // ---------- fRatioPercent ----------
  describe('fRatioPercent', () => {
    it('formats decimal ratios as percentages', () => {
      expect(fRatioPercent(0.2341, { maximumFractionDigits: 2 })).toBe('23.41%');
      expect(fRatioPercent(-0.1523, { maximumFractionDigits: 2 })).toBe('-15.23%');
    });

    it('supports ratios greater than one', () => {
      expect(fRatioPercent(1.1)).toBe('110%');
    });

    it('returns empty string for nullish and NaN values', () => {
      expect(fRatioPercent(null)).toBe('');
      expect(fRatioPercent(undefined)).toBe('');
      expect(fRatioPercent(NaN)).toBe('');
    });
  });

  // ---------- fShortenNumber ----------
  describe('fShortenNumber', () => {
    it('shortens to 万', () => {
      expect(fShortenNumber(1234567)).toMatch(/123.*万/);
    });

    it('keeps small number as is', () => {
      expect(fShortenNumber(1500)).toBe('1500');
    });

    it('returns empty string for null', () => {
      expect(fShortenNumber(null)).toBe('');
    });
  });

  // ---------- fWanYuan ----------
  describe('fWanYuan', () => {
    it('formats value >= 10000万 as 亿', () => {
      expect(fWanYuan(50000)).toBe('5.00亿');
    });

    it('formats value < 10000万 as 万', () => {
      expect(fWanYuan(1234.5)).toBe('1234.50万');
    });

    it('returns - for null', () => {
      expect(fWanYuan(null)).toBe('-');
    });

    it('supports custom decimals', () => {
      expect(fWanYuan(50000, 1)).toBe('5.0亿');
    });

    it('handles negative values', () => {
      expect(fWanYuan(-50000)).toBe('-5.00亿');
      expect(fWanYuan(-100)).toBe('-100.00万');
    });
  });

  // ---------- fQianYuan ----------
  describe('fQianYuan', () => {
    it('formats >= 100000千元 as 亿', () => {
      expect(fQianYuan(200000)).toBe('2.00亿');
    });

    it('formats < 100000千元 as 万', () => {
      expect(fQianYuan(500)).toBe('50.00万');
    });

    it('returns - for null', () => {
      expect(fQianYuan(null)).toBe('-');
    });
  });

  // ---------- fWanYi ----------
  describe('fWanYi', () => {
    it('formats >= 1亿 as 亿', () => {
      expect(fWanYi(200000000)).toBe('2.00亿');
    });

    it('formats < 1亿 as 万', () => {
      expect(fWanYi(50000)).toBe('5.00万');
    });

    it('appends suffix', () => {
      expect(fWanYi(200000000, '手')).toBe('2.00亿手');
      expect(fWanYi(50000, '股')).toBe('5.00万股');
    });

    it('returns - for null', () => {
      expect(fWanYi(null)).toBe('-');
    });
  });

  describe('yuanToYi', () => {
    it('converts yuan to yi without rounding', () => {
      expect(yuanToYi(100_000_000)).toBe(1);
      expect(yuanToYi(-250_000_000)).toBe(-2.5);
      expect(yuanToYi(3_089_290_144)).toBe(30.89290144);
    });
  });

  // ---------- fPctChg ----------
  describe('fPctChg', () => {
    it('adds + prefix for positive values', () => {
      expect(fPctChg(1.85)).toBe('+1.85%');
    });

    it('adds - prefix for negative values', () => {
      expect(fPctChg(-2.3)).toBe('-2.30%');
    });

    it('no + prefix for zero', () => {
      expect(fPctChg(0)).toBe('0.00%');
    });

    it('returns - for null', () => {
      expect(fPctChg(null)).toBe('-');
    });
  });

  // ---------- fRatePercent ----------
  describe('fRatePercent', () => {
    it('formats rate with %', () => {
      expect(fRatePercent(0.23)).toBe('0.23%');
    });

    it('returns - for null', () => {
      expect(fRatePercent(null)).toBe('-');
    });
  });
});
