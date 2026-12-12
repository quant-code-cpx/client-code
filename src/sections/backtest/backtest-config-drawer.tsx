import type { BacktestRunDetailResponse } from 'src/api/backtest';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';

import { fmtTradeDate } from 'src/utils/format-time';
import { fRatioPercent } from 'src/utils/format-number';

import { COPY_FIELDS } from './utils/copied-run';
import {
  UNIVERSE_OPTIONS,
  BENCHMARK_OPTIONS,
  PRICE_MODE_OPTIONS,
  STRATEGY_TYPE_LABEL,
  REBALANCE_FREQUENCY_OPTIONS,
} from './constants';

// ----------------------------------------------------------------------

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.75 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography
        variant="caption"
        sx={{ fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}
      >
        {value}
      </Typography>
    </Box>
  );
}

function displaySetting(detail: BacktestRunDetailResponse, key: keyof typeof COPY_FIELDS) {
  const value = detail[key];
  if (value == null) return '未记录';
  if (typeof value === 'boolean') return value ? '开启' : '关闭';
  if (key === 'commissionRate' || key === 'stampDutyRate' || key === 'maxWeightPerStock')
    return fRatioPercent(value, { maximumFractionDigits: 4 });
  if (key === 'slippageBps') return `${value} 基点`;
  if (key === 'minCommission') return `${value} 元`;
  if (key === 'minDaysListed') return detail.universe === 'ALL_A' ? `${value} 天` : '不适用';
  return String(value);
}

interface BacktestConfigDrawerProps {
  detail: BacktestRunDetailResponse;
}

export function BacktestConfigDrawer({ detail }: BacktestConfigDrawerProps) {
  const benchmarkLabel =
    BENCHMARK_OPTIONS.find((o) => o.value === detail.benchmarkTsCode)?.label ??
    detail.benchmarkTsCode;
  const universeLabel =
    UNIVERSE_OPTIONS.find((o) => o.value === detail.universe)?.label ?? detail.universe;
  const freqLabel =
    REBALANCE_FREQUENCY_OPTIONS.find((o) => o.value === detail.rebalanceFrequency)?.label ??
    detail.rebalanceFrequency;
  const priceLabel =
    PRICE_MODE_OPTIONS.find((o) => o.value === detail.priceMode)?.label ?? detail.priceMode;
  const strategyLabel = STRATEGY_TYPE_LABEL[detail.strategyType] ?? detail.strategyType;

  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, md: 6 }}>
        <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
          基础配置
        </Typography>
        <InfoRow label="策略类型" value={strategyLabel} />
        <Divider />
        <InfoRow
          label="回测区间"
          value={`${fmtTradeDate(detail.startDate)} ~ ${fmtTradeDate(detail.endDate)}`}
        />
        <Divider />
        <InfoRow label="基准指数" value={benchmarkLabel} />
        <Divider />
        <InfoRow label="股票池" value={universeLabel} />
        {detail.universe === 'CUSTOM' && (
          <InfoRow
            label="自定义标的"
            value={detail.customUniverseTsCodes?.join('、') || '未记录'}
          />
        )}
        <Divider />
        <InfoRow label="调仓频率" value={freqLabel} />
        <Divider />
        <InfoRow label="成交模式" value={priceLabel} />
        <Divider />
        <InfoRow label="初始资金" value={`¥ ${detail.initialCapital.toLocaleString()}`} />
      </Grid>

      <Grid size={{ xs: 12, md: 6 }}>
        <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
          策略参数
        </Typography>
        {Object.entries(detail.strategyConfig)
          .filter(([key]) => key !== 'minDaysListed')
          .map(([key, val]) => (
            <Box key={key}>
              <InfoRow
                label={key}
                value={
                  val == null ? '—' : typeof val === 'object' ? JSON.stringify(val) : String(val)
                }
              />
              <Divider />
            </Box>
          ))}
        <Typography variant="subtitle2" sx={{ mb: 1, mt: 2, fontWeight: 600 }}>
          交易费用与约束
        </Typography>
        {(Object.keys(COPY_FIELDS) as Array<keyof typeof COPY_FIELDS>).map((key) => (
          <InfoRow key={key} label={COPY_FIELDS[key]} value={displaySetting(detail, key)} />
        ))}
      </Grid>
    </Grid>
  );
}
