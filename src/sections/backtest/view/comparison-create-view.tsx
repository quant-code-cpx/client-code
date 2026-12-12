import type { ComparisonConfigResponse } from 'src/api/backtest';

import dayjs from 'dayjs';
import { useLocation } from 'react-router';
import { useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import FormControl from '@mui/material/FormControl';

import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';

import { DashboardContent } from 'src/layouts/dashboard';
import { getRunDetail, createComparison } from 'src/api/backtest';

import { Iconify } from 'src/components/iconify';
import { DatePicker } from 'src/components/date-picker';

import { ComparisonStrategyCard } from '../comparison-strategy-card';
import { BacktestStockAutocomplete } from '../backtest-stock-autocomplete';
import { strategyFields, restoreComparisonStrategy } from '../utils/strategy-config';
import {
  RANKING_FACTORS,
  UNIVERSE_OPTIONS,
  BENCHMARK_OPTIONS,
  DEFAULT_COMPARISON_STRATEGY,
} from '../constants';
import {
  canCompareCount,
  MAX_COMPARISON_RUNS,
  MIN_COMPARISON_RUNS,
  COMPARISON_COUNT_HINT,
  isComparisonSelection,
} from '../utils/comparison-selection';

import type { CreateComparisonFormState, ComparisonStrategyFormItem } from '../types';

// ----------------------------------------------------------------------

const DEFAULT_FORM: CreateComparisonFormState = {
  name: '',
  strategies: [
    {
      ...DEFAULT_COMPARISON_STRATEGY,
      label: '策略1',
      ...strategyFields('SCREENING_ROTATION'),
    },
    {
      ...DEFAULT_COMPARISON_STRATEGY,
      label: '策略2',
      ...strategyFields('FACTOR_RANKING'),
    },
  ],
  startDate: '2020-01-01',
  endDate: '2024-12-31',
  benchmarkTsCode: '000300.SH',
  universe: 'HS300',
  customUniverseTsCodes: [],
  initialCapital: 1000000,
};

const COMPARISON_PREFILL_KEY = 'compare:create-prefill:v1';
const STOCK_CODE = /^\d{6}\.(?:SZ|SH|BJ)$/;
const MAX_COMMON_STOCKS = 500;

function stockList(value: unknown): string[] {
  if (value == null) return [];
  if (!Array.isArray(value) || !value.every((code) => typeof code === 'string')) {
    throw new Error('历史股票池格式无效，请重新选择任务');
  }
  return value;
}

function strategyIssue(item: ComparisonStrategyFormItem, universe: Set<string> | null) {
  switch (item.strategyType) {
    case 'MA_CROSS_SINGLE': {
      const { tsCode, shortWindow, longWindow } = item.strategyConfig;
      if (!STOCK_CODE.test(tsCode)) return '请选择均线择时股票';
      if (universe && !universe.has(tsCode)) return '均线择时股票不在通用股票池内';
      if (
        !Number.isInteger(shortWindow) ||
        !Number.isInteger(longWindow) ||
        shortWindow < 1 ||
        shortWindow > 250 ||
        longWindow > 500 ||
        shortWindow >= longWindow
      )
        return '短、长均线周期应为正整数，短周期须小于长周期且分别不超过 250、500';
      break;
    }
    case 'FACTOR_RANKING':
    case 'SCREENING_ROTATION':
      if (
        item.strategyType === 'FACTOR_RANKING' &&
        !RANKING_FACTORS.includes(item.strategyConfig.factorName)
      )
        return '请选择支持的排序因子';
      if (
        !Number.isInteger(item.strategyConfig.topN) ||
        item.strategyConfig.topN < 1 ||
        item.strategyConfig.topN > 500
      )
        return 'Top N 应为 1 至 500 的整数';
      break;
    case 'CUSTOM_POOL_REBALANCE': {
      const { tsCodes, customWeights, weightMode } = item.strategyConfig;
      if (!tsCodes.length || tsCodes.length > 100 || tsCodes.some((code) => !STOCK_CODE.test(code)))
        return '请选择 1 至 100 只有效的策略标的';
      if (universe && !tsCodes.some((code) => universe.has(code)))
        return '策略标的与通用股票池没有交集';
      if (weightMode === 'CUSTOM') {
        const valid = customWeights.every(
          ({ tsCode, weight }) =>
            tsCodes.includes(tsCode) && Number.isFinite(weight) && weight > 0 && weight <= 1
        );
        const sum = customWeights.reduce((total, entry) => total + entry.weight, 0);
        if (!valid || Math.abs(sum - 1) > 0.001) return '自定义权重必须为正且合计为 100%';
      }
      break;
    }
    case 'FACTOR_SCREENING_ROTATION':
      if (!item.strategyConfig.conditions.length) return '缺少因子选股条件，请重新选择任务';
      break;
    default:
      return '策略类型不受支持，请重新选择';
  }
  return '';
}

function comparisonIssue(form: CreateComparisonFormState) {
  if (!canCompareCount(form.strategies.length)) return COMPARISON_COUNT_HINT;
  const custom = form.universe === 'CUSTOM' ? new Set(form.customUniverseTsCodes) : null;
  if (
    custom &&
    (!custom.size ||
      form.customUniverseTsCodes.length > MAX_COMMON_STOCKS ||
      form.customUniverseTsCodes.some((code) => !STOCK_CODE.test(code)))
  )
    return '通用自定义股票池需选择 1 至 500 只有效股票';
  for (const [index, item] of form.strategies.entries()) {
    const issue = strategyIssue(item, custom);
    if (issue) return `策略 ${index + 1}，${issue}`;
  }
  return '';
}

function normalizeFormDate(value: string | null | undefined) {
  if (!value) return '';
  if (/^\d{8}$/.test(value)) {
    return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  }
  return value.slice(0, 10);
}

function buildFormFromComparisonConfig(
  config: ComparisonConfigResponse
): CreateComparisonFormState {
  const { commonConfig } = config;

  return {
    name: commonConfig.name ? `${commonConfig.name}（复制）` : '复制多策略对比',
    strategies: config.strategies.map((strategy, index) => ({
      label: strategy.label ?? `策略${index + 1}`,
      ...restoreComparisonStrategy(
        strategy.strategyType ?? strategy.type ?? '',
        strategy.strategyConfig ?? strategy.config ?? null
      ),
      rebalanceFrequency: strategy.rebalanceFrequency ?? strategy.freq ?? 'MONTHLY',
    })),
    startDate: normalizeFormDate(commonConfig.startDate),
    endDate: normalizeFormDate(commonConfig.endDate),
    benchmarkTsCode: commonConfig.benchmarkTsCode ?? '000300.SH',
    universe: commonConfig.universe ?? 'HS300',
    customUniverseTsCodes: stockList(commonConfig.customUniverseTsCodes),
    initialCapital: commonConfig.initialCapital ?? 1000000,
  };
}

// ----------------------------------------------------------------------

export function ComparisonCreateView() {
  const location = useLocation();
  return <ComparisonForm key={location.key} state={location.state} />;
}

type ComparisonState = { sourceRunIds?: unknown; comparisonConfig?: ComparisonConfigResponse };

function ComparisonForm({ state }: { state: ComparisonState | null }) {
  const router = useRouter();
  const sourceRunIds = state?.sourceRunIds;
  const invalidSelection = sourceRunIds !== undefined && !isComparisonSelection(sourceRunIds);
  const [form, setForm] = useState<CreateComparisonFormState>(DEFAULT_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [prefillLoading, setPrefillLoading] = useState(sourceRunIds !== undefined);
  const [prefillError, setPrefillError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [confirmUniverse, setConfirmUniverse] = useState(false);
  const issue = comparisonIssue(form);

  useEffect(() => {
    if (sourceRunIds !== undefined) return;

    try {
      if (state?.comparisonConfig) {
        setForm(buildFormFromComparisonConfig(state.comparisonConfig));
        return;
      }
      const storedComparisonConfig = window.sessionStorage.getItem(COMPARISON_PREFILL_KEY);
      if (storedComparisonConfig) {
        window.sessionStorage.removeItem(COMPARISON_PREFILL_KEY);
        setForm(buildFormFromComparisonConfig(JSON.parse(storedComparisonConfig)));
      }
    } catch {
      setPrefillError('历史对比配置不完整或策略类型不受支持，请返回回测历史重新选择');
    }
  }, [state, sourceRunIds]);

  useEffect(() => {
    if (!isComparisonSelection(sourceRunIds)) return undefined;
    let cancelled = false;
    setPrefillLoading(true);
    setPrefillError('');

    Promise.all(sourceRunIds.map((runId) => getRunDetail(runId)))
      .then((details) => {
        if (cancelled) return;
        if (details.some((detail, index) => detail?.runId !== sourceRunIds[index])) {
          throw new Error('部分回测任务不可用，请返回回测历史重新选择');
        }
        const first = details[0];
        const poolKeys = details.map((detail) =>
          detail.universe === 'CUSTOM'
            ? JSON.stringify([...stockList(detail.customUniverseTsCodes)].sort())
            : detail.universe
        );
        setConfirmUniverse(new Set(poolKeys).size > 1);
        setForm({
          name: `历史任务对比（${details.length} 条）`,
          strategies: details.map((detail, index) => ({
            label: detail.name ?? `任务 ${index + 1}`,
            ...restoreComparisonStrategy(detail.strategyType, detail.strategyConfig ?? null),
            rebalanceFrequency: detail.rebalanceFrequency,
          })),
          startDate: normalizeFormDate(first.startDate),
          endDate: normalizeFormDate(first.endDate),
          benchmarkTsCode: first.benchmarkTsCode,
          universe: first.universe,
          customUniverseTsCodes: stockList(first.customUniverseTsCodes),
          initialCapital: first.initialCapital,
        });
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setPrefillError(err instanceof Error && err.message ? err.message : '历史任务预填失败');
      })
      .finally(() => {
        if (!cancelled) setPrefillLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sourceRunIds, attempt]);

  const updateStrategy = useCallback((index: number, next: ComparisonStrategyFormItem) => {
    setForm((prev) => {
      const strategies = [...prev.strategies];
      strategies[index] = next;
      return { ...prev, strategies };
    });
  }, []);

  const addStrategy = useCallback(() => {
    setForm((prev) => ({
      ...prev,
      strategies: [
        ...prev.strategies,
        {
          ...DEFAULT_COMPARISON_STRATEGY,
          label: `策略${prev.strategies.length + 1}`,
          ...strategyFields('SCREENING_ROTATION'),
        },
      ],
    }));
  }, []);

  const removeStrategy = useCallback((index: number) => {
    setForm((prev) => ({
      ...prev,
      strategies: prev.strategies.filter((_, i) => i !== index),
    }));
  }, []);

  const handleSubmit = useCallback(async () => {
    if (issue || confirmUniverse || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const toApiDate = (d: string) => d.replace(/-/g, '');
      const res = await createComparison({
        name: form.name || undefined,
        strategies: form.strategies.map((s) => ({
          label: s.label || undefined,
          strategyType: s.strategyType,
          strategyConfig:
            s.strategyType === 'CUSTOM_POOL_REBALANCE' && s.strategyConfig.weightMode === 'EQUAL'
              ? { tsCodes: s.strategyConfig.tsCodes, weightMode: 'EQUAL' }
              : s.strategyConfig,
          rebalanceFrequency: s.rebalanceFrequency,
        })),
        startDate: toApiDate(form.startDate),
        endDate: toApiDate(form.endDate),
        benchmarkTsCode: form.benchmarkTsCode,
        universe: form.universe,
        ...(form.universe === 'CUSTOM'
          ? { customUniverseTsCodes: form.customUniverseTsCodes }
          : {}),
        initialCapital: form.initialCapital,
      });
      window.sessionStorage.setItem(`compare:job:${res.groupId}`, res.jobId);
      router.push(`/backtest/comparison/${res.groupId}`, { state: { jobId: res.jobId } });
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败');
    } finally {
      setSubmitting(false);
    }
  }, [form, router, issue, confirmUniverse, submitting]);

  if (invalidSelection || prefillError) {
    return (
      <DashboardContent>
        <Alert severity="error" sx={{ mb: 2 }}>
          {invalidSelection ? `${COMPARISON_COUNT_HINT}，任务不能重复或为空` : prefillError}
        </Alert>
        <Button component={RouterLink} href="/backtest/runs">
          返回回测历史
        </Button>
        {prefillError && sourceRunIds !== undefined && (
          <Button onClick={() => setAttempt((n) => n + 1)}>重试</Button>
        )}
      </DashboardContent>
    );
  }
  if (prefillLoading) {
    return (
      <DashboardContent>
        <Button disabled>正在预填…</Button>
      </DashboardContent>
    );
  }
  const submitButtonLabel = submitting ? '提交中…' : '提交对比任务';

  return (
    <DashboardContent>
      <Box sx={{ mb: 4, display: 'flex', alignItems: 'center', gap: 2 }}>
        <Button
          component={RouterLink}
          href="/backtest"
          startIcon={<Iconify icon="solar:arrow-left-bold" width={18} />}
          variant="text"
          size="small"
        >
          返回工作台
        </Button>
        <Typography component="h1" variant="h4">
          多策略对比
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 8 }}>
          {/* Strategy cards */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 2 }}>
            {form.strategies.map((s, i) => (
              <ComparisonStrategyCard
                key={i}
                index={i}
                item={s}
                onChange={(patch) => updateStrategy(i, patch)}
                onRemove={() => removeStrategy(i)}
                canRemove={form.strategies.length > MIN_COMPARISON_RUNS}
              />
            ))}
          </Box>

          {form.strategies.length < MAX_COMPARISON_RUNS && (
            <Button
              variant="outlined"
              startIcon={<Iconify icon="solar:add-circle-bold" width={18} />}
              onClick={addStrategy}
              size="small"
            >
              添加策略 ({form.strategies.length}/{MAX_COMPARISON_RUNS})
            </Button>
          )}
        </Grid>

        <Grid size={{ xs: 12, md: 4 }}>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
                通用参数
              </Typography>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField
                  id="comparison-name"
                  name="name"
                  fullWidth
                  size="small"
                  label="对比名称（可选）"
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                />

                <Box sx={{ display: 'flex', gap: 2 }}>
                  <DatePicker
                    label="开始日期"
                    value={form.startDate ? dayjs(form.startDate) : null}
                    onChange={(v) =>
                      setForm((prev) => ({ ...prev, startDate: v?.format('YYYY-MM-DD') ?? '' }))
                    }
                    sx={{ width: '100%' }}
                  />
                  <DatePicker
                    label="结束日期"
                    value={form.endDate ? dayjs(form.endDate) : null}
                    onChange={(v) =>
                      setForm((prev) => ({ ...prev, endDate: v?.format('YYYY-MM-DD') ?? '' }))
                    }
                    sx={{ width: '100%' }}
                  />
                </Box>

                <TextField
                  fullWidth
                  size="small"
                  label="初始资金"
                  type="number"
                  value={form.initialCapital}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, initialCapital: Number(e.target.value) }))
                  }
                />

                <FormControl size="small" fullWidth>
                  <InputLabel id="comparison-benchmark-label">基准指数</InputLabel>
                  <Select
                    id="comparison-benchmark"
                    name="benchmarkTsCode"
                    labelId="comparison-benchmark-label"
                    label="基准指数"
                    value={form.benchmarkTsCode}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, benchmarkTsCode: e.target.value }))
                    }
                  >
                    {BENCHMARK_OPTIONS.map((o) => (
                      <MenuItem key={o.value} value={o.value}>
                        {o.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl size="small" fullWidth>
                  <InputLabel id="comparison-universe-label">股票池</InputLabel>
                  <Select
                    id="comparison-universe"
                    name="universe"
                    labelId="comparison-universe-label"
                    label="股票池"
                    value={form.universe}
                    onChange={(e) => setForm((prev) => ({ ...prev, universe: e.target.value }))}
                  >
                    {UNIVERSE_OPTIONS.map((o) => (
                      <MenuItem key={o.value} value={o.value}>
                        {o.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                {form.universe === 'CUSTOM' && (
                  <BacktestStockAutocomplete
                    label="通用股票池标的"
                    value={form.customUniverseTsCodes}
                    maxItems={Math.max(MAX_COMMON_STOCKS, form.customUniverseTsCodes.length)}
                    helperText={`所有策略共用，已选 ${form.customUniverseTsCodes.length}/${MAX_COMMON_STOCKS} 只`}
                    onChange={(customUniverseTsCodes) =>
                      setForm((prev) => ({ ...prev, customUniverseTsCodes }))
                    }
                  />
                )}
                {confirmUniverse && (
                  <Alert severity="warning">
                    历史任务使用了不同的股票池。对比任务只能共用一个股票池，当前预填首条任务的股票池，请检查后确认。
                    <Button onClick={() => setConfirmUniverse(false)}>确认使用通用股票池</Button>
                  </Alert>
                )}
              </Box>
            </CardContent>
          </Card>

          <Divider sx={{ my: 2 }} />

          {issue && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {issue}
            </Alert>
          )}
          <Button
            fullWidth
            variant="contained"
            size="large"
            disabled={submitting || !!issue || confirmUniverse}
            onClick={handleSubmit}
            startIcon={<Iconify icon="solar:play-circle-bold" width={20} />}
          >
            {submitButtonLabel}
          </Button>
        </Grid>
      </Grid>
    </DashboardContent>
  );
}
