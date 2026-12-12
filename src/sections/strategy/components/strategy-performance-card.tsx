import type { Strategy, StrategyPerformance } from 'src/api/strategy';

import { useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import Skeleton from '@mui/material/Skeleton';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';

import { useListRequest } from 'src/hooks/use-list-request';

import { fmtTradeDate } from 'src/utils/format-time';
import { fRatioPercent } from 'src/utils/format-number';

import { getStrategyPerformance } from 'src/api/strategy';

import { QuoteText, getQuoteColor } from './quote-text';

// ----------------------------------------------------------------------

interface StrategyPerformanceCardProps {
  strategy: Strategy;
}

/** 最新一次回测的 4 大 KPI + NAV 迷你折线图（Sparkline） */
export function StrategyPerformanceCard({ strategy }: StrategyPerformanceCardProps) {
  const theme = useTheme();
  const load = useCallback(
    (signal: AbortSignal) => getStrategyPerformance(strategy.id, signal),
    [strategy.id]
  );
  const { data, loading, error, reload } = useListRequest(load, {
    errorMessage: '加载业绩快照失败',
  });
  const perf =
    data &&
    (data.navSeries?.length ||
      data.baseline ||
      [data.totalReturn, data.annualizedReturn, data.sharpeRatio, data.maxDrawdown].some(
        (value) => value != null
      ))
      ? data
      : null;

  return (
    <Card>
      <CardHeader
        title="业绩快照"
        subheader={
          perf?.navSeries?.length
            ? `${fmtTradeDate(perf.navSeries[0].date)} ~ ${fmtTradeDate(perf.navSeries[perf.navSeries.length - 1].date)}`
            : undefined
        }
        slotProps={{
          title: { variant: 'subtitle1' },
          subheader: { variant: 'caption' },
        }}
        sx={{ pb: 0 }}
      />
      <CardContent>
        {loading && (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 2 }}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} variant="rounded" height={52} />
            ))}
          </Box>
        )}

        {!loading && error && (
          <Alert
            severity="error"
            action={
              <Button onClick={reload} color="inherit" size="small">
                重试
              </Button>
            }
          >
            {/Cannot (POST|GET)|404/i.test(error) ? '业绩数据暂不可用' : error}
          </Alert>
        )}

        {!loading && !error && perf && (
          <>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 2, mb: 2 }}>
              <KpiItem label="累计收益" value={perf?.totalReturn ?? null} format="percent" />
              <KpiItem label="年化收益" value={perf?.annualizedReturn ?? null} format="percent" />
              <KpiItem label="夏普比率" value={perf?.sharpeRatio ?? null} format="number" />
              <KpiItem
                label="最大回撤"
                value={perf?.maxDrawdown ?? null}
                format="percent"
                isDrawdown
              />
            </Box>

            {/* Baseline comparison */}
            {perf?.baseline && (
              <>
                <Divider sx={{ my: 1 }} />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="caption" color="text.secondary">
                    基准累计收益：
                  </Typography>
                  <QuoteText value={perf.baseline.totalReturn} format="percent" variant="caption" />
                </Box>
              </>
            )}

            {/* Sparkline */}
            {perf?.navSeries && perf.navSeries.length > 1 && (
              <Box sx={{ mt: 2 }}>
                <NavSparkline
                  series={perf.navSeries}
                  baseline={perf.baseline?.navSeries ?? null}
                  color={getQuoteColor(perf.totalReturn, theme)}
                />
              </Box>
            )}
          </>
        )}

        {!loading && !error && !perf && (
          <Typography variant="body2" color="text.secondary">
            暂无回测数据，请先运行回测
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------------

interface KpiItemProps {
  label: string;
  value: number | null;
  format: 'percent' | 'number';
  isDrawdown?: boolean;
}

function KpiItem({ label, value, format, isDrawdown }: KpiItemProps) {
  const theme = useTheme();

  // 最大回撤用特殊颜色逻辑：回撤越大（负值越大）越红
  const color = isDrawdown
    ? value !== null && value < 0
      ? theme.palette.error.main
      : theme.palette.text.secondary
    : getQuoteColor(value, theme);

  const formatted =
    value === null
      ? '--'
      : format === 'percent'
        ? (value > 0 ? '+' : '') + fRatioPercent(value)
        : value.toFixed(2);

  return (
    <Box sx={{ p: 1.5, borderRadius: 1, bgcolor: 'background.neutral' }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
        {label}
      </Typography>
      <Typography
        variant="subtitle1"
        sx={{
          color,
          fontFeatureSettings: '"tnum"',
          fontVariantNumeric: 'tabular-nums',
          fontWeight: 600,
        }}
      >
        {formatted}
      </Typography>
    </Box>
  );
}

// ----------------------------------------------------------------------

const W = 280;
const H = 60;
const PAD = 4;

export function buildNavPaths(
  series: StrategyPerformance['navSeries'],
  baseline: StrategyPerformance['navSeries'] | null
) {
  const normalize = (points: StrategyPerformance['navSeries']) => {
    const sorted = points
      .filter((point) => Number.isFinite(point.nav))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length < 2 || sorted[0].nav <= 0) return [];
    return sorted.map(({ date, nav }) => ({ date, nav: nav / sorted[0].nav }));
  };
  const strategy = normalize(series);
  const benchmark = normalize(baseline ?? []);
  const all = [...strategy, ...benchmark];
  const dates = new Map(
    [...new Set(all.map((point) => point.date))].sort().map((date, i) => [date, i])
  );
  const values = all.map((point) => point.nav);
  const min = Math.min(...values);
  const range = Math.max(...values) - min;
  const path = (points: typeof strategy) =>
    points
      .map(({ date, nav }, i) => {
        const x = PAD + ((dates.get(date) ?? 0) / Math.max(1, dates.size - 1)) * (W - 2 * PAD);
        const y = range ? H - PAD - ((nav - min) / range) * (H - 2 * PAD) : H / 2;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  return {
    strategyPath: path(strategy),
    benchmarkPath: path(benchmark),
    baselineChange: benchmark.length
      ? ((benchmark[benchmark.length - 1].nav - 1) * 100).toFixed(2)
      : null,
  };
}

/** 简易 SVG Sparkline，不引入额外图表库 */
function NavSparkline({
  series,
  baseline,
  color,
}: {
  series: Array<{ date: string; nav: number }>;
  baseline: Array<{ date: string; nav: number }> | null;
  color: string | undefined;
}) {
  const theme = useTheme();
  const { strategyPath, benchmarkPath, baselineChange } = buildNavPaths(series, baseline);
  if (!strategyPath) return null;
  return (
    <Box>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', overflow: 'visible' }}>
        {benchmarkPath && (
          <path
            d={benchmarkPath}
            fill="none"
            stroke={theme.palette.text.disabled}
            strokeWidth={1}
            strokeDasharray="3 2"
          />
        )}
        <path
          d={strategyPath}
          fill="none"
          stroke={color ?? theme.palette.text.primary}
          strokeWidth={1.5}
        />
      </svg>
      {baselineChange !== null && (
        <Box sx={{ display: 'flex', gap: 1, mt: 0.5 }}>
          <Tooltip title="策略 NAV 曲线" placement="top">
            <Chip
              size="small"
              label="策略"
              sx={{
                height: 20,
                fontSize: 12,
                bgcolor: color ?? 'text.primary',
                color: 'common.white',
              }}
            />
          </Tooltip>
          <Tooltip title="基准 NAV 曲线（虚线）" placement="top">
            <Chip
              size="small"
              label={`基准 ${Number(baselineChange) > 0 ? '+' : ''}${baselineChange}%`}
              sx={{ height: 20, fontSize: 12 }}
              variant="outlined"
            />
          </Tooltip>
        </Box>
      )}
    </Box>
  );
}
