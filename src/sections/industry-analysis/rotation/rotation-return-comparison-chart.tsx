import { useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Skeleton from '@mui/material/Skeleton';
import TextField from '@mui/material/TextField';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import Autocomplete from '@mui/material/Autocomplete';

import { periodToDays } from 'src/utils/format-time';

import { fetchReturnComparison, type ReturnComparisonResult } from 'src/api/market';

import { Chart, useChart } from 'src/components/chart';

// ----------------------------------------------------------------------

const MAX_SECTORS = 8;

function periodLabel(days: number): string {
  const labels: Record<number, string> = { 5: '1周', 20: '1月', 60: '3月', 120: '6月', 250: '1年' };
  return labels[days] ?? `${days}天`;
}

function formatChartPercent(value: string | number | number[] | null | undefined): string {
  if (value == null) return '-';
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? `${num > 0 ? '+' : ''}${num.toFixed(1)}%` : '-';
}

function formatTooltipPercent(value: string | number | number[] | null | undefined): string {
  if (value == null) return '-';
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? `${num > 0 ? '+' : ''}${num.toFixed(2)}%` : '-';
}

// ----------------------------------------------------------------------

type Props = {
  tradeDate?: string;
  period?: string;
  refreshKey?: number;
};

export function RotationReturnComparisonChart({ tradeDate, period, refreshKey }: Props) {
  const theme = useTheme();
  const [selectedSectors, setSelectedSectors] = useState<string[]>([]);
  const [data, setData] = useState<ReturnComparisonResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setData(null);

    const periodDays = period ? periodToDays(period) : undefined;

    fetchReturnComparison({
      trade_date: tradeDate,
      periods: periodDays ? [periodDays] : [5, 20, 60],
      sort_period: periodDays ?? 20,
      order: 'desc',
    })
      .then((res) => {
        if (!cancelled) setData(res ?? null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '加载收益对比数据失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tradeDate, period, refreshKey]);

  const handleSectorChange = useCallback((_: unknown, value: string[]) => {
    if (value.length <= MAX_SECTORS) setSelectedSectors(value);
  }, []);

  // Apply sector filter; if nothing selected use top 15 (by first period return)
  const allSectors = data?.sectors ?? [];
  const names = new Map(allSectors.map((s) => [s.tsCode ?? s.name, s.name]));
  const options = Array.from(names.keys());
  const filteredSectors =
    selectedSectors.length > 0
      ? allSectors.filter((s) => selectedSectors.includes(s.tsCode ?? s.name))
      : allSectors.slice(0, 15);

  // 后端当前不提供基准序列；周期键取自行业数据，避免伪造 0 收益基准。
  const periodKeys = data?.periods ?? [];

  // Build grouped bar series: one series per period
  const barSeries = periodKeys.map((pk) => ({
    name: periodLabel(pk),
    data: filteredSectors.map((s) => {
      const point = s.data.find((d) => d.periodDays === pk);
      return point?.cumReturn == null ? null : Math.round(point.cumReturn * 100) / 100;
    }),
  }));

  const hasChartData = barSeries.some((s) => s.data.some((v) => v != null));

  const categories = filteredSectors.map((s) => s.name);

  const chartOptions = useChart({
    chart: {
      type: 'bar',
      toolbar: { show: false },
    },
    colors: [theme.palette.primary.main, theme.palette.warning.main, theme.palette.info.main],
    plotOptions: {
      bar: {
        columnWidth: categories.length <= 5 ? '40%' : '65%',
        borderRadius: 2,
        dataLabels: { position: 'top' },
      },
    },
    dataLabels: {
      enabled: categories.length <= 8,
      offsetY: -18,
      style: { fontSize: '12px', colors: [theme.palette.text.primary] },
      formatter: formatChartPercent,
    },
    xaxis: {
      categories,
      labels: { rotate: -35, style: { fontSize: '12px' } },
    },
    yaxis: {
      labels: { formatter: (v: number) => `${v.toFixed(1)}%` },
      title: { text: '涨跌幅 (%)' },
    },
    tooltip: {
      shared: true,
      intersect: false,
      y: { formatter: formatTooltipPercent },
    },
    legend: { position: 'top', horizontalAlign: 'left' },
  });

  const chartHeight = Math.max(320, categories.length * 22 + 80);

  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
          <Typography variant="h6">行业收益对比</Typography>
          <Typography variant="caption" color="text.secondary">
            最多选 {MAX_SECTORS} 个行业
          </Typography>
        </Box>

        <Autocomplete
          multiple
          size="small"
          options={options}
          loading={loading}
          getOptionLabel={(code) => names.get(code) ?? code}
          value={selectedSectors}
          onChange={handleSectorChange}
          renderValue={(value, getItemProps) =>
            value.map((option, index) => {
              const { key, ...itemProps } = getItemProps({ index });
              return (
                <Chip
                  key={key}
                  label={names.get(option) ?? (loading ? option : option + '（本期无数据）')}
                  size="small"
                  {...itemProps}
                />
              );
            })
          }
          renderInput={(params) => (
            <TextField
              {...params}
              label="选择行业"
              placeholder={selectedSectors.length === 0 ? '不选默认显示前15个行业，可搜索' : ''}
              size="small"
            />
          )}
          sx={{ mb: 2 }}
          limitTags={MAX_SECTORS}
          getOptionDisabled={() => selectedSectors.length >= MAX_SECTORS}
        />

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {!loading && data?.benchmark === null && (
          <Alert severity="info" sx={{ mb: 2 }}>
            后端暂未提供沪深300基准收益，当前仅展示行业收益。
          </Alert>
        )}

        {loading ? (
          <Skeleton variant="rectangular" height={320} />
        ) : !hasChartData ? (
          <Box
            sx={{ height: 320, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Typography color="text.disabled">暂无数据</Typography>
          </Box>
        ) : (
          <Chart
            type="bar"
            series={barSeries}
            options={chartOptions}
            sx={{ height: chartHeight }}
          />
        )}
      </CardContent>
    </Card>
  );
}
