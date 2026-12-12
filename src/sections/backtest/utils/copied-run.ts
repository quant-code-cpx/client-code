import type { BacktestRunDetailResponse } from 'src/api/backtest';

export const COPY_FIELDS = {
  commissionRate: '佣金费率',
  stampDutyRate: '印花税率',
  minCommission: '最低佣金',
  slippageBps: '滑点',
  maxPositions: '最大持仓数量',
  maxWeightPerStock: '单票上限',
  minDaysListed: '最小上市天数',
  enableTradeConstraints: '交易约束',
  enableT1Restriction: 'T+1 限制',
  partialFillEnabled: '部分成交',
} as const;

type CopySource = Pick<
  BacktestRunDetailResponse,
  | keyof typeof COPY_FIELDS
  | 'runId'
  | 'strategyType'
  | 'name'
  | 'startDate'
  | 'endDate'
  | 'benchmarkTsCode'
  | 'universe'
  | 'initialCapital'
  | 'rebalanceFrequency'
  | 'priceMode'
  | 'strategyConfig'
  | 'customUniverseTsCodes'
>;

export function buildCopyState(detail: CopySource) {
  // 兼容未记录成本的旧任务。空值需要明确提示，0 费用和关闭的约束均需保留。
  const missingFields: string[] = [];
  const settings: Record<string, number | boolean> = {};
  for (const key of Object.keys(COPY_FIELDS) as Array<keyof typeof COPY_FIELDS>) {
    const value = detail[key];
    if (value == null) missingFields.push(COPY_FIELDS[key]);
    else settings[key] = value;
  }
  const codes = detail.customUniverseTsCodes ?? detail.strategyConfig.tsCodes;
  const customUniverseTsCodes = Array.isArray(codes)
    ? codes.filter((code): code is string => typeof code === 'string')
    : [];
  if (detail.universe === 'CUSTOM' && !customUniverseTsCodes.length)
    missingFields.push('自定义股票池');
  return {
    ...settings,
    missingFields,
    customUniverseTsCodes,
    templateId: detail.strategyType,
    strategyType: detail.strategyType,
    name: detail.name ? `${detail.name}（复制）` : '复制回测任务',
    startDate: detail.startDate,
    endDate: detail.endDate,
    benchmarkTsCode: detail.benchmarkTsCode,
    universe: detail.universe,
    initialCapital: detail.initialCapital,
    rebalanceFrequency: detail.rebalanceFrequency,
    priceMode: detail.priceMode,
    strategyConfig: detail.strategyConfig,
  };
}
