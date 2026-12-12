import {
  fDate,
  fToNow,
  fDateTime,
  fmtTradeDate,
  periodToDays,
  isSameTradeDate,
} from '../format-time';

// ----------------------------------------------------------------------

describe('format-time', () => {
  it.each(['20260717', '2026-07-17', '2026-07-17T00:00:00.000Z'])(
    '保持交易日 %s 的日历日期',
    (date) => {
      expect(fmtTradeDate(date)).toBe('2026-07-17');
      expect(fmtTradeDate(date, 'YYYYMMDD')).toBe('20260717');
    }
  );

  it('保留调用方的缺值文案，比较仅针对两个有效交易日', () => {
    expect(fmtTradeDate('', 'YYYY-MM-DD', '最新交易日')).toBe('最新交易日');
    expect(isSameTradeDate('20260717', '2026-07-17T00:00:00Z')).toBe(true);
    expect(isSameTradeDate('20260717', '2026-07-18')).toBe(false);
    expect(isSameTradeDate('', null)).toBe(false);
    expect(isSameTradeDate('20260230', '20260230')).toBe(false);
  });

  it('严格区分真实闰日和无效日期', () => {
    expect(fmtTradeDate('20240229')).toBe('2024-02-29');
    for (const date of [
      '20260229',
      '20260230',
      '2026-02-30T00:00:00Z',
      '2026-07-17Text',
      '',
      null,
    ]) {
      expect(fmtTradeDate(date)).toBe('—');
    }
  });

  // ---------- fDate ----------
  describe('fDate', () => {
    it('formats date with default template', () => {
      // Default template: "YYYY-MM-DD"
      const result = fDate('2024-04-17');
      expect(result).toBe('2024-04-17');
    });

    it('formats date with custom template', () => {
      const result = fDate('2024-04-17', 'YYYY-MM-DD');
      expect(result).toBe('2024-04-17');
    });

    it('returns "—" for null', () => {
      expect(fDate(null)).toBe('—');
    });

    it('returns "—" for undefined', () => {
      expect(fDate(undefined)).toBe('—');
    });

    it('handles ISO 8601 string', () => {
      const result = fDate('2025-01-15T10:30:00.000Z', 'YYYY-MM-DD');
      expect(result).toBe('2025-01-15');
    });

    it('returns "—" for invalid string input', () => {
      expect(fDate('not-a-date')).toBe('—');
      expect(fDate('abc123')).toBe('—');
    });
  });

  // ---------- fDateTime ----------
  describe('fDateTime', () => {
    it('formats datetime with default template', () => {
      const result = fDateTime('2024-04-17T14:30:00');
      // Default template: "YYYY-MM-DD HH:mm"
      expect(result).toMatch(/2024-04-17/);
    });

    it('formats datetime with custom template', () => {
      const result = fDateTime('2024-04-17T14:30:00', 'YYYY-MM-DD HH:mm');
      expect(result).toBe('2024-04-17 14:30');
    });

    it('returns "—" for null', () => {
      expect(fDateTime(null)).toBe('—');
    });
  });

  // ---------- fToNow ----------
  describe('fToNow', () => {
    it('returns relative time string', () => {
      // A date far in the past
      const result = fToNow('2020-01-01');
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
      expect(result).not.toBe('—');
    });

    it('returns "—" for null', () => {
      expect(fToNow(null)).toBe('—');
    });
  });

  describe('periodToDays', () => {
    it('maps 3M/6M/1Y to 60/120/250 trading days', () => {
      expect(periodToDays('3m')).toBe(60);
      expect(periodToDays('6m')).toBe(120);
      expect(periodToDays('1y')).toBe(250);
    });
  });
});
