import type { HsgtFlowHistoryItem } from 'src/api/market';

import dayjs from 'dayjs';
import { useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { fmtTradeDate as fmtDate } from 'src/utils/format-time';

import { fetchHsgtFlow, fetchHsgtTrend } from 'src/api/market';

import { Chart, useChart } from 'src/components/chart';

// ----------------------------------------------------------------------

const PERIODS = [
  { value: '1m', label: '1M' },
  { value: '3m', label: '3M' },
  { value: '6m', label: '6M' },
  { value: '1y', label: '1Y' },
] as const;

type Period = (typeof PERIODS)[number]['value'];

/** 百万元 → 亿元 */
function toYi(v: number | null | undefined): number | null {
  return v == null ? null : +(v / 100).toFixed(2);
}

// ----------------------------------------------------------------------

export function HsgtTrendChart({ tradeDate }: { tradeDate?: string }) {
  const [period, setPeriod] = useState<Period>('3m');
  const [attempt, setAttempt] = useState(0);
  const [viewMode, setViewMode] = useState<'total' | 'split'>('total');
  const [data, setData] = useState<HsgtFlowHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    setData([]);
    // 趋势接口仅支持最新日。历史查询按日历区间从支持截止日的港通明细中截取。
    const start = dayjs(tradeDate).subtract(
      Number(period.slice(0, -1)),
      period.endsWith('y') ? 'year' : 'month'
    );
    const request = tradeDate
      ? fetchHsgtFlow({
          trade_date: tradeDate,
          days: Math.min(365, dayjs(tradeDate).diff(start, 'day') + 1),
        }).then((res) => res?.history ?? [])
      : fetchHsgtTrend({ period }).then((res) => res?.data ?? []);
    request
      .then((rows) => {
        if (!cancelled)
          setData(
            rows.filter((row) => {
              if (!row.tradeDate) return false;
              const date = fmtDate(row.tradeDate, 'YYYYMMDD');
              return !tradeDate || (date >= start.format('YYYYMMDD') && date <= tradeDate);
            })
          );
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '加载沪深港通趋势失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [period, tradeDate, attempt]);

  const categories = data.map((d) => fmtDate(d.tradeDate ?? ''));
  const channelA = data.map((d) => toYi(d.hgt));
  const channelB = data.map((d) => toYi(d.sgt));
  const channelALabel = '沪股通';
  const channelBLabel = '深股通';

  const totalSeries = [
    { name: '北向净买入', type: 'column' as const, data: data.map((d) => toYi(d.northMoney)) },
  ];
  const splitSeries = [
    { name: channelALabel, type: 'column' as const, data: channelA },
    { name: channelBLabel, type: 'column' as const, data: channelB },
  ];

  const baseChartOpts = {
    chart: { stacked: false },
    stroke: { width: [0], curve: 'smooth' as const },
    plotOptions: {
      bar: {
        columnWidth: '60%',
        borderRadius: 2,
      },
    },
    xaxis: { categories, labels: { rotate: -30 } },
    yaxis: [
      {
        title: { text: '每日净买入（亿元）' },
        labels: { formatter: (v: number) => `${v.toFixed(0)}亿` },
      },
    ],
    tooltip: { shared: true, intersect: false },
    legend: { show: true },
  };

  const totalOptions = useChart({
    ...baseChartOpts,
    chart: { type: 'bar' as const, stacked: false },
  });
  const splitOptions = useChart({
    ...baseChartOpts,
    chart: { type: 'bar' as const, stacked: true },
    stroke: { width: [0, 0] },
  });

  const activeSeries = viewMode === 'split' ? splitSeries : totalSeries;
  const hasValues = activeSeries.some((s) => s.data.some((value) => value != null));
  const activeOptions = viewMode === 'split' ? splitOptions : totalOptions;

  return (
    <Card>
      <CardContent sx={{ pb: '16px !important' }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          alignItems={{ sm: 'center' }}
          justifyContent="space-between"
          spacing={1}
          sx={{ mb: 2 }}
        >
          <Typography variant="h6">北向净买入趋势</Typography>

          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <ToggleButtonGroup
              exclusive
              value={viewMode}
              size="small"
              onChange={(_, v) => {
                if (v) setViewMode(v);
              }}
            >
              <ToggleButton value="total">合计</ToggleButton>
              <ToggleButton value="split">通道拆分</ToggleButton>
            </ToggleButtonGroup>

            <ToggleButtonGroup
              exclusive
              value={period}
              size="small"
              onChange={(_, v) => {
                if (v) setPeriod(v);
              }}
            >
              {PERIODS.map((p) => (
                <ToggleButton key={p.value} value={p.value}>
                  {p.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Stack>
        </Stack>

        {error && (
          <Alert
            severity="error"
            sx={{ mb: 2 }}
            action={<Button onClick={() => setAttempt((x) => x + 1)}>重试</Button>}
          >
            {error}
          </Alert>
        )}

        {loading ? (
          <Skeleton variant="rectangular" height={320} />
        ) : error ? null : !hasValues ? (
          <Box
            sx={{
              minHeight: 120,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'text.secondary',
            }}
          >
            <Typography variant="body2">
              {(categories.at(-1) ?? '') >= '2024-08-19'
                ? '所选区间无可用北向净买入数据，2024-08-19 起不再披露。'
                : '暂无数据'}
            </Typography>
          </Box>
        ) : (
          <Chart type="bar" series={activeSeries} options={activeOptions} sx={{ height: 320 }} />
        )}
      </CardContent>
    </Card>
  );
}
