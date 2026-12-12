import type { PortfolioPerformanceResponse } from 'src/api/portfolio';

import dayjs from 'dayjs';
import { useState, useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { getPerformance } from 'src/api/portfolio';

import { Chart, useChart } from 'src/components/chart';
import { DatePicker } from 'src/components/date-picker';

import { BENCHMARK_OPTIONS } from 'src/sections/backtest/constants';

// ----------------------------------------------------------------------

function toApiDate(yyyymmdd: string) {
  return yyyymmdd.replace(/-/g, '');
}

function defaultStartDate() {
  return dayjs().subtract(1, 'year').format('YYYY-MM-DD');
}

function defaultEndDate() {
  return dayjs().format('YYYY-MM-DD');
}

function fPct(v: number | null | undefined) {
  if (v == null) return '--';
  return `${(v * 100).toFixed(2)}%`;
}

function f2(v: number | null | undefined) {
  if (v == null) return '--';
  return v.toFixed(4);
}

// ----------------------------------------------------------------------

interface MetricCardProps {
  label: string;
  value: string;
}

function MetricCard({ label, value }: MetricCardProps) {
  return (
    <Card>
      <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Typography variant="caption" color="text.secondary">
          {label}
        </Typography>
        <Typography variant="h6" fontWeight={700}>
          {value}
        </Typography>
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------------

interface PortfolioPerformanceTabProps {
  portfolioId: string;
}

export function PortfolioPerformanceTab({ portfolioId }: PortfolioPerformanceTabProps) {
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [endDate, setEndDate] = useState(defaultEndDate);
  const [benchmark, setBenchmark] = useState('000300.SH');
  const [data, setData] = useState<PortfolioPerformanceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchData = useCallback(async () => {
    setData(null);
    if (
      !startDate ||
      !endDate ||
      !dayjs(startDate).isValid() ||
      !dayjs(endDate).isValid() ||
      startDate > endDate
    ) {
      setError('请确认起止日期及其顺序');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await getPerformance({
        portfolioId,
        startDate: toApiDate(startDate),
        endDate: toApiDate(endDate),
        benchmarkTsCode: benchmark,
      });
      setData(res);
    } catch {
      setError('加载业绩数据失败');
    } finally {
      setLoading(false);
    }
  }, [portfolioId, startDate, endDate, benchmark]);

  const m = data?.metrics;
  const categories = data?.series.map((s) => s.date) ?? [];
  const navData = data?.series.map((s) => Number(s.portfolioNav.toFixed(4))) ?? [];
  const bchData = data?.series.map((s) => Number(s.benchmarkNav.toFixed(4))) ?? [];

  const chartOptions = useChart({
    chart: { type: 'line', toolbar: { show: false } },
    stroke: { width: [2, 2], curve: 'smooth' },
    dataLabels: { enabled: false },
    xaxis: { type: 'category', categories, tickAmount: 8 },
    yaxis: { labels: { formatter: (v: number) => v.toFixed(4) } },
    tooltip: {
      shared: true,
      intersect: false,
      y: { formatter: (v: number) => v.toFixed(4) },
    },
    legend: { show: true },
  });

  const series = [
    { name: '组合净值', data: navData },
    { name: `基准净值 (${data?.benchmarkTsCode ?? benchmark})`, data: bchData },
  ];

  const metrics = [
    { label: '总收益率', value: fPct(m?.totalReturn) },
    { label: '年化收益率', value: fPct(m?.annualizedReturn) },
    { label: '基准收益率', value: fPct(m?.benchmarkReturn) },
    { label: '超额收益', value: fPct(m?.excessReturn) },
    { label: '跟踪误差', value: fPct(m?.trackingError) },
    { label: '信息比率', value: f2(m?.informationRatio) },
    { label: '夏普比率', value: f2(m?.sharpeRatio) },
    { label: '最大回撤', value: fPct(m?.maxDrawdown) },
  ];

  return (
    <Box>
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <DatePicker
              disabled={loading}
              label="开始日期"
              value={startDate ? dayjs(startDate) : null}
              onChange={(v) => {
                setData(null);
                setStartDate(v?.format('YYYY-MM-DD') ?? '');
              }}
            />
            <DatePicker
              disabled={loading}
              label="结束日期"
              value={endDate ? dayjs(endDate) : null}
              onChange={(v) => {
                setData(null);
                setEndDate(v?.format('YYYY-MM-DD') ?? '');
              }}
            />
            <TextField
              select
              size="small"
              label="基准指数"
              value={benchmark}
              disabled={loading}
              onChange={(event) => {
                setBenchmark(event.target.value);
                setData(null);
              }}
              sx={{ minWidth: 220 }}
            >
              {BENCHMARK_OPTIONS.map(({ label, value }) => (
                <MenuItem key={value} value={value}>
                  {label} · {value}
                </MenuItem>
              ))}
            </TextField>
            <Button variant="outlined" onClick={fetchData} disabled={loading}>
              查询
            </Button>
          </Box>
        </CardContent>
      </Card>

      {loading && <Skeleton variant="rectangular" height={320} sx={{ borderRadius: 2 }} />}
      {!loading && error && <Alert severity="error">{error}</Alert>}
      {!loading && data && (
        <>
          {data.accountingStatus === 'NOT_READY' ? (
            <Alert severity="info" sx={{ mb: 3 }}>
              {data.qualityFlags.includes('BENCHMARK_NOT_READY')
                ? '基准指数数据尚未就绪，请选择其他指数或日期。'
                : '组合快照或现金账本尚未就绪，暂不展示零值绩效指标。'}
            </Alert>
          ) : null}
          {data.accountingStatus === 'ESTIMATED' ? (
            <Alert severity="warning" sx={{ mb: 3 }}>
              区间内含历史持仓校正，净值可用，但已实现盈亏口径不完整。
            </Alert>
          ) : null}
          {data.qualityFlags.includes('REQUEST_CLIPPED_TO_LEDGER_COVERAGE') ? (
            <Alert severity="info" sx={{ mb: 3 }}>
              查询起点已自动裁剪到现金账本起始日 {data.coverageStart ?? '--'}。
            </Alert>
          ) : null}
          {data.accountingStatus !== 'NOT_READY' ? (
            <Grid container spacing={2} sx={{ mb: 3 }}>
              {metrics.map(({ label, value }) => (
                <Grid key={label} size={{ xs: 6, sm: 4, md: 3 }}>
                  <MetricCard label={label} value={value} />
                </Grid>
              ))}
            </Grid>
          ) : null}

          {data.series.length > 0 ? (
            <Card>
              <CardContent>
                <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
                  净值走势对比
                </Typography>
                <Chart type="line" series={series} options={chartOptions} sx={{ height: 320 }} />
              </CardContent>
            </Card>
          ) : data.accountingStatus !== 'NOT_READY' ? (
            <Alert severity="info">所选日期范围内暂无业绩数据</Alert>
          ) : null}
        </>
      )}
    </Box>
  );
}
