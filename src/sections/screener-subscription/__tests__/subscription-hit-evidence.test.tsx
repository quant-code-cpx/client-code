import { screen } from '@testing-library/react';

import { renderWithProviders } from 'src/test/test-utils';

import { SubscriptionHitEvidenceTable } from '../subscription-hit-evidence';

it('预览区分基础条件、因子多条件和技术事件，保留零值、区间、前值及事件日期', () => {
  renderWithProviders(
    <SubscriptionHitEvidenceTable
      evidence={[
        {
          tsCode: '600519.SH',
          kind: 'MATCH',
          reason: '满足基础选股',
          details: { filters: { minRoe: 10, minDvTtm: 3 } },
        },
        {
          tsCode: '600519.SH',
          kind: 'MATCH',
          reason: '满足因子筛选',
          details: {
            conditions: [
              {
                factorId: 'roe',
                label: '净资产收益率',
                operator: 'GTE',
                currentValue: 18,
                percentile: null,
                compareValue: 15,
              },
              {
                factorId: 'pb',
                label: '市净率',
                operator: 'BETWEEN',
                currentValue: 0,
                percentile: null,
                compareValue: [0, 1.5],
              },
            ],
          },
        },
        {
          tsCode: '600519.SH',
          kind: 'EVENT',
          reason: '技术信号触发',
          details: {
            eventTradeDate: '20261125',
            events: [
              {
                metricId: 'signal.macd',
                eventType: 'GOLDEN_CROSS',
                strength: 1,
                evidence: {
                  displayName: 'MACD 金叉',
                  previous: { macdDif: -0.2 },
                  current: { macdDif: 0.3 },
                },
              },
            ],
          },
        },
      ]}
    />
  );
  for (const value of [
    '≥ 10%',
    '≥ 3%',
    '净资产收益率',
    '市净率',
    '0',
    '0 ~ 1.5',
    'MACD 金叉',
    '2026-11-25',
    'macdDif -0.2',
    'macdDif 0.3',
  ]) {
    expect(screen.getByText(value)).toBeInTheDocument();
  }
});
