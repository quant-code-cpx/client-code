import { RANK_BY_OPTIONS, buildDefaultForm, DEFAULT_STRATEGY_CONFIGS } from '../constants';

import type {
  BacktestRunForm,
  StrategyTemplateId,
  StrategyConfigByTemplate,
  ComparisonStrategyFields,
} from '../types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function numberOrDefault(value: unknown, fallback: number) {
  return finite(value) ? value : fallback;
}

function readFilters(value: unknown) {
  if (!isRecord(value)) return undefined;
  const filters: NonNullable<StrategyConfigByTemplate['FACTOR_RANKING']['optionalFilters']> = {};
  for (const field of ['minTotalMv', 'minTurnoverRate', 'maxPeTtm'] as const) {
    const n = value[field];
    if (finite(n)) filters[field] = n;
  }
  return Object.keys(filters).length ? filters : undefined;
}

// 服务端历史快照与本地草稿都可能缺字段。只在恢复时补默认值，编辑中允许暂时清空。
type Readers = {
  [K in StrategyTemplateId]: (raw: Record<string, unknown>) => StrategyConfigByTemplate[K];
};
const readers: Readers = {
  MA_CROSS_SINGLE(raw) {
    const defaults = DEFAULT_STRATEGY_CONFIGS.MA_CROSS_SINGLE;
    return {
      tsCode: typeof raw.tsCode === 'string' ? raw.tsCode : '',
      shortWindow: numberOrDefault(raw.shortWindow, defaults.shortWindow),
      longWindow: numberOrDefault(raw.longWindow, defaults.longWindow),
      allowFlat: typeof raw.allowFlat === 'boolean' ? raw.allowFlat : defaults.allowFlat,
      ...(raw.priceField === 'close' ? { priceField: 'close' } : {}),
    };
  },
  SCREENING_ROTATION(raw) {
    const defaults = DEFAULT_STRATEGY_CONFIGS.SCREENING_ROTATION;
    return {
      rankBy: RANK_BY_OPTIONS.find((o) => o.value === raw.rankBy)?.value ?? defaults.rankBy,
      rankOrder: raw.rankOrder === 'asc' ? 'asc' : defaults.rankOrder,
      topN: numberOrDefault(raw.topN, defaults.topN),
      ...(finite(raw.minDaysListed) ? { minDaysListed: raw.minDaysListed } : {}),
    };
  },
  FACTOR_RANKING(raw) {
    const defaults = DEFAULT_STRATEGY_CONFIGS.FACTOR_RANKING;
    const optionalFilters = readFilters(raw.optionalFilters);
    return {
      factorName: typeof raw.factorName === 'string' ? raw.factorName : '',
      topN: numberOrDefault(raw.topN, defaults.topN),
      rankOrder: raw.rankOrder === 'asc' ? 'asc' : defaults.rankOrder,
      ...(optionalFilters ? { optionalFilters } : {}),
      ...(finite(raw.minDaysListed) ? { minDaysListed: raw.minDaysListed } : {}),
    };
  },
  CUSTOM_POOL_REBALANCE(raw) {
    const weights: unknown[] = Array.isArray(raw.customWeights) ? raw.customWeights : [];
    return {
      tsCodes: stockCodes(raw.tsCodes),
      weightMode: raw.weightMode === 'CUSTOM' ? 'CUSTOM' : 'EQUAL',
      customWeights: weights.flatMap((w) =>
        isRecord(w) && typeof w.tsCode === 'string' && finite(w.weight)
          ? [{ tsCode: w.tsCode, weight: w.weight }]
          : []
      ),
    };
  },
  FACTOR_SCREENING_ROTATION(raw) {
    return { ...raw, conditions: Array.isArray(raw.conditions) ? raw.conditions : [] };
  },
};

export function isStrategyTemplateId(value: string): value is StrategyTemplateId {
  return Object.prototype.hasOwnProperty.call(readers, value);
}

export function readStrategyConfig<K extends StrategyTemplateId>(
  type: K,
  value: unknown
): StrategyConfigByTemplate[K] {
  return readers[type](isRecord(value) ? value : {});
}

export function strategyFields<K extends StrategyTemplateId>(
  strategyType: K,
  raw: unknown = DEFAULT_STRATEGY_CONFIGS[strategyType]
) {
  return { strategyType, strategyConfig: readStrategyConfig(strategyType, raw) };
}

function stockCodes(value: unknown) {
  return Array.isArray(value)
    ? value.filter((code): code is string => typeof code === 'string' && !!code.trim())
    : [];
}

/** 每次以新的默认表单为基准，旧草稿可将股票池、上市天数保存在模板参数里。 */
export function restoreBacktestForm(
  template: StrategyTemplateId,
  saved: Record<string, unknown>
): BacktestRunForm {
  const defaults = buildDefaultForm();
  const nested = isRecord(saved.strategyConfig) ? saved.strategyConfig : {};
  const scalars = Object.fromEntries(
    Object.entries(defaults)
      .filter(([, initial]) => typeof initial !== 'object')
      .map(([key, initial]) => {
        const value = saved[key];
        const valid = typeof initial === 'number' ? finite(value) : typeof initial === typeof value;
        return [key, valid ? value : initial];
      })
  );
  const customUniverseTsCodes = stockCodes(
    Array.isArray(saved.customUniverseTsCodes) ? saved.customUniverseTsCodes : nested.tsCodes
  );
  const minDaysListed = numberOrDefault(
    saved.minDaysListed,
    numberOrDefault(nested.minDaysListed, defaults.minDaysListed)
  );
  return {
    ...defaults,
    ...scalars,
    customUniverseTsCodes,
    minDaysListed,
    ...(template === 'CUSTOM_POOL_REBALANCE' ? { universe: 'CUSTOM' } : {}),
    strategyConfig: readStrategyConfig(
      template,
      template === 'CUSTOM_POOL_REBALANCE' ? { ...nested, tsCodes: customUniverseTsCodes } : nested
    ),
  };
}

/** 保存的对比任务可能还使用 type/config。已知模板用面板相同的读取规则。 */
export function restoreComparisonStrategy(
  strategyType: string,
  config: unknown
): ComparisonStrategyFields {
  const raw = config ?? null;
  switch (strategyType) {
    case 'MA_CROSS_SINGLE':
      return strategyFields(strategyType, raw);
    case 'SCREENING_ROTATION':
      return strategyFields(strategyType, raw);
    case 'FACTOR_RANKING':
      return strategyFields(strategyType, raw);
    case 'CUSTOM_POOL_REBALANCE':
      return strategyFields(strategyType, raw);
    case 'FACTOR_SCREENING_ROTATION':
      return strategyFields(strategyType, raw);
    default:
      throw new Error('历史对比包含未支持的策略类型，请重新选择任务');
  }
}
