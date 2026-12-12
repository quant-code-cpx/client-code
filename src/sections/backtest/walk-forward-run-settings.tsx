import dayjs from 'dayjs';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import FormControl from '@mui/material/FormControl';

import { Iconify } from 'src/components/iconify';
import { DatePicker } from 'src/components/date-picker';

import { WalkForwardWindowPreview } from './walk-forward-window-preview';
import { estimateCalendarCoverageDays, computeTotalParamCombinations } from './walk-forward-utils';
import {
  UNIVERSE_OPTIONS,
  BENCHMARK_OPTIONS,
  WF_OPTIMIZE_METRIC_OPTIONS,
  REBALANCE_FREQUENCY_OPTIONS,
} from './constants';

import type { WalkForwardStrategy, CreateWalkForwardFormState } from './types';

// ----------------------------------------------------------------------

type Props = {
  form: CreateWalkForwardFormState;
  submitting: boolean;
  onChange: (patch: Partial<Omit<CreateWalkForwardFormState, keyof WalkForwardStrategy>>) => void;
  onSubmit: () => void;
};

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function validationMessage(form: CreateWalkForwardFormState, stepDays: number) {
  const { inSampleDays, outOfSampleDays, paramSearchSpace, fullStartDate, fullEndDate } = form;
  if (form.baseStrategyType === 'MA_CROSS_SINGLE' && !form.baseStrategyConfig.tsCode.trim())
    return '请选择均线择时的标的股票';
  if (form.baseStrategyType === 'FACTOR_RANKING' && !form.baseStrategyConfig.factorName.trim())
    return '请选择排序因子';
  const entries = Object.values(paramSearchSpace);
  if (!entries.length) return '请至少启用一个参数搜索空间';
  for (const item of entries) {
    if (item.type === 'enum') {
      const values = item.values ?? [];
      if (
        !values.length ||
        values.length > 100 ||
        values.some((v) => !positiveInteger(v)) ||
        new Set(values).size !== values.length
      ) {
        return '每组枚举请输入 1 至 100 个不重复的正整数';
      }
    } else if (
      !positiveInteger(item.min) ||
      !positiveInteger(item.max) ||
      !positiveInteger(item.step) ||
      item.min > item.max
    ) {
      return '区间和步长须为正整数，最小值不得大于最大值';
    }
  }
  if (computeTotalParamCombinations(paramSearchSpace) > 1000) return '参数组合不得超过 1000 组';
  if (
    !positiveInteger(inSampleDays) ||
    inSampleDays < 60 ||
    inSampleDays > 2520 ||
    !positiveInteger(outOfSampleDays) ||
    outOfSampleDays < 20 ||
    outOfSampleDays > 504 ||
    !positiveInteger(stepDays) ||
    stepDays < 20 ||
    stepDays > 504
  )
    return '请按标注范围设置窗口和步进天数';
  const days = estimateCalendarCoverageDays(fullStartDate, fullEndDate);
  if (!days || days < inSampleDays + outOfSampleDays) return '请选择可生成完整窗口的日期区间';
  if (form.initialCapital < 1000 || !Number.isFinite(form.initialCapital))
    return '初始资金不得低于 1000 元';
  return '';
}

export function WalkForwardRunSettings({ form, submitting, onChange, onSubmit }: Props) {
  const isRollingMode = form.mode === 'ROLLING';
  const stepDays = isRollingMode ? form.outOfSampleDays : form.stepDays;
  const issue = validationMessage(form, stepDays);

  return (
    <>
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
            {isRollingMode ? 'Rolling 窗口设置' : 'WF 窗口设置'}
          </Typography>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <DatePicker
                label="全量开始日期"
                value={form.fullStartDate ? dayjs(form.fullStartDate) : null}
                onChange={(value) => onChange({ fullStartDate: value?.format('YYYY-MM-DD') ?? '' })}
                sx={{ width: '100%' }}
              />
              <DatePicker
                label="全量结束日期"
                value={form.fullEndDate ? dayjs(form.fullEndDate) : null}
                onChange={(value) => onChange({ fullEndDate: value?.format('YYYY-MM-DD') ?? '' })}
                sx={{ width: '100%' }}
              />
            </Box>

            <TextField
              fullWidth
              size="small"
              label={isRollingMode ? '回看天数' : '样本内天数'}
              type="number"
              value={form.inSampleDays}
              onChange={(event) => onChange({ inSampleDays: Number(event.target.value) })}
              helperText="60–2520 自然日"
            />
            <TextField
              fullWidth
              size="small"
              label={isRollingMode ? '持有期天数' : '样本外天数'}
              type="number"
              value={form.outOfSampleDays}
              onChange={(event) => onChange({ outOfSampleDays: Number(event.target.value) })}
              helperText="20–504 自然日"
            />
            <TextField
              fullWidth
              size="small"
              label="步进天数"
              type="number"
              value={stepDays}
              disabled={isRollingMode}
              onChange={(event) => onChange({ stepDays: Number(event.target.value) })}
              helperText={isRollingMode ? '与持有期相同' : '20–504 自然日'}
            />

            <FormControl size="small" fullWidth>
              <InputLabel id="walk-forward-optimize-metric-label">优化指标</InputLabel>
              <Select
                id="walk-forward-optimize-metric"
                name="optimizeMetric"
                labelId="walk-forward-optimize-metric-label"
                label="优化指标"
                value={form.optimizeMetric}
                onChange={(event) => onChange({ optimizeMetric: event.target.value })}
              >
                {WF_OPTIMIZE_METRIC_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </CardContent>
      </Card>

      <Box sx={{ mb: 3 }}>
        <WalkForwardWindowPreview
          fullStartDate={form.fullStartDate}
          fullEndDate={form.fullEndDate}
          inSampleDays={form.inSampleDays}
          outOfSampleDays={form.outOfSampleDays}
          stepDays={stepDays}
          paramSearchSpace={form.paramSearchSpace}
        />
      </Box>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
            通用参数
          </Typography>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField
              fullWidth
              size="small"
              label="初始资金"
              type="number"
              value={form.initialCapital}
              onChange={(event) => onChange({ initialCapital: Number(event.target.value) })}
            />

            <FormControl size="small" fullWidth>
              <InputLabel id="walk-forward-benchmark-label">基准指数</InputLabel>
              <Select
                id="walk-forward-benchmark"
                name="benchmarkTsCode"
                labelId="walk-forward-benchmark-label"
                label="基准指数"
                value={form.benchmarkTsCode}
                onChange={(event) => onChange({ benchmarkTsCode: event.target.value })}
              >
                {BENCHMARK_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" fullWidth>
              <InputLabel id="walk-forward-universe-label">股票池</InputLabel>
              <Select
                id="walk-forward-universe"
                name="universe"
                labelId="walk-forward-universe-label"
                label="股票池"
                value={form.universe}
                onChange={(event) => onChange({ universe: event.target.value })}
              >
                {UNIVERSE_OPTIONS.filter((option) => option.value !== 'CUSTOM').map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" fullWidth>
              <InputLabel id="walk-forward-rebalance-label">调仓频率</InputLabel>
              <Select
                id="walk-forward-rebalance"
                name="rebalanceFrequency"
                labelId="walk-forward-rebalance-label"
                label="调仓频率"
                value={form.rebalanceFrequency}
                onChange={(event) => onChange({ rebalanceFrequency: event.target.value })}
              >
                {REBALANCE_FREQUENCY_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </CardContent>
      </Card>

      <Divider sx={{ my: 2 }} />

      <Button
        fullWidth
        variant="contained"
        size="large"
        disabled={submitting || !!issue}
        onClick={onSubmit}
        startIcon={<Iconify icon="solar:play-circle-bold" width={20} />}
      >
        {submitting ? '提交中…' : isRollingMode ? '提交 Rolling 任务' : '提交 Walk-Forward 任务'}
      </Button>

      {issue && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ mt: 1, display: 'block', textAlign: 'center' }}
        >
          {issue}
        </Typography>
      )}
    </>
  );
}
