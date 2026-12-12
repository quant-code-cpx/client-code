import { it, expect, describe, expectTypeOf } from 'vitest';

import { buildDefaultStrategyConfig } from '../constants';
import { strategyFields, readStrategyConfig, restoreBacktestForm } from '../utils/strategy-config';

import type { MaCrossConfig, FactorRankingConfig, WalkForwardStrategy } from '../types';

describe('配置与策略模板的对应关系', () => {
  it('均线和因子配置不可互换，旧草稿只恢复有效字段', () => {
    const ma = readStrategyConfig('MA_CROSS_SINGLE', {
      tsCode: '000001.SZ',
      shortWindow: 8,
      longWindow: null,
      allowFlat: false,
      topN: 50,
    });
    expectTypeOf<{
      baseStrategyType: 'MA_CROSS_SINGLE';
      baseStrategyConfig: FactorRankingConfig;
    }>().not.toMatchTypeOf<WalkForwardStrategy>();
    expectTypeOf(ma).toEqualTypeOf<MaCrossConfig>();
    expectTypeOf(ma).not.toMatchTypeOf<FactorRankingConfig>();
    expect(ma).toEqual({ tsCode: '000001.SZ', shortWindow: 8, longWindow: 20, allowFlat: false });
    expect(
      readStrategyConfig('MA_CROSS_SINGLE', {
        tsCode: 10,
        shortWindow: Infinity,
        allowFlat: 'false',
      })
    ).toEqual(buildDefaultStrategyConfig('MA_CROSS_SINGLE'));
  });
  it('过滤器中的合法零值与空值分别处理，模板切换清除旧参数', () => {
    const fields = strategyFields('FACTOR_RANKING', {
      rankOrder: 'invalid',
      factorName: 'pb',
      optionalFilters: { minTotalMv: 0, minTurnoverRate: null },
      tsCode: '000001.SZ',
    });
    expect(fields.strategyConfig).toEqual({
      rankOrder: 'desc',
      topN: 20,
      factorName: 'pb',
      optionalFilters: { minTotalMv: 0 },
    });
    expect(strategyFields('SCREENING_ROTATION').strategyConfig).toEqual(
      buildDefaultStrategyConfig('SCREENING_ROTATION')
    );
    expect(
      readStrategyConfig('FACTOR_SCREENING_ROTATION', {
        conditions: [{ factorName: 'pb' }],
        weightMethod: 'EQUAL',
      })
    ).toMatchObject({ conditions: [{ factorName: 'pb' }], weightMethod: 'EQUAL' });
  });
  it('自定义池兼容无权重旧版，排除非法标的与非数值权重', () => {
    expect(
      readStrategyConfig('CUSTOM_POOL_REBALANCE', {
        tsCodes: ['000001.SZ', null, 0],
        customWeights: [null, { tsCode: '000001.SZ', weight: '0.1' }],
      })
    ).toEqual({ tsCodes: ['000001.SZ'], weightMode: 'EQUAL', customWeights: [] });
  });
});

it('输入中的零值不能被非零的模板默认值遮盖', () => {
  expect(readStrategyConfig('MA_CROSS_SINGLE', { shortWindow: 0 }).shortWindow).toBe(0);
  expect(readStrategyConfig('FACTOR_RANKING', { topN: 0 }).topN).toBe(0);
});
it('每次恢复从干净的表单开始，数组区分缺失与主动清空，保留最小上市天数 0', () => {
  const nested = { tsCodes: ['000001.SZ'], minDaysListed: 0 };
  const form = restoreBacktestForm('CUSTOM_POOL_REBALANCE', {
    customUniverseTsCodes: null,
    strategyConfig: nested,
  });
  expect(form.customUniverseTsCodes).toEqual(nested.tsCodes);
  expect(form.strategyConfig.tsCodes).toEqual(nested.tsCodes);
  expect(form.universe).toBe('CUSTOM');
  expect(form.minDaysListed).toBe(0);
  const next = restoreBacktestForm('SCREENING_ROTATION', {
    customUniverseTsCodes: [],
    minDaysListed: 15,
    strategyConfig: nested,
  });
  expect(next.customUniverseTsCodes).toEqual([]);
  expect(next.minDaysListed).toBe(15);
  expect(
    restoreBacktestForm('CUSTOM_POOL_REBALANCE', { customUniverseTsCodes: null })
      .customUniverseTsCodes
  ).toEqual([]);
});
