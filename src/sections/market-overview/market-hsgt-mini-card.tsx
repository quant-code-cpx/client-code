import type { HsgtFlowHistoryItem } from 'src/api/market';

import { varAlpha } from 'minimal-shared/utils';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Divider from '@mui/material/Divider';
import Skeleton from '@mui/material/Skeleton';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { RouterLink } from 'src/routes/components';

import { fmtTradeDate } from 'src/utils/format-time';

import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------

const SPARKLINE_DAYS = 10;

/** 百万元 → 亿元 */
function toYi(v: number | null | undefined): number | null {
  return v != null ? v / 100 : null;
}

function flowColor(v: number | null | undefined): 'error.main' | 'success.main' | 'text.secondary' {
  if (v == null) return 'text.secondary';
  if (v > 0) return 'error.main';
  if (v < 0) return 'success.main';
  return 'text.secondary';
}

function formatYi(v: number | null | undefined): string {
  if (v == null) return '—';
  const yi = toYi(v);
  if (yi == null) return '—';
  return `${yi > 0 ? '+' : ''}${yi.toFixed(2)}亿`;
}

// ── Mini Sparkline (SVG) ─────────────────────────────────────────

function MiniSparkline({ values, positive }: { values: Array<number | null>; positive: boolean }) {
  const theme = useTheme();
  const color = positive ? theme.palette.error.main : theme.palette.success.main;
  const w = 80;
  const h = 28;

  const validValues = values.filter((value): value is number => value != null);
  if (validValues.length < 2) return null;

  const min = Math.min(...validValues);
  const max = Math.max(...validValues);
  const range = max - min || 1;

  const segments: string[] = [];
  let currentSegment: string[] = [];

  values.forEach((value, index) => {
    if (value == null) {
      if (currentSegment.length >= 2) segments.push(currentSegment.join(' '));
      currentSegment = [];
      return;
    }

    const x = (index / (values.length - 1)) * w;
    const y = h - ((value - min) / range) * h;
    currentSegment.push(`${x},${y}`);
  });

  if (currentSegment.length >= 2) segments.push(currentSegment.join(' '));
  if (segments.length === 0) return null;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      {segments.map((points) => (
        <polyline key={points} points={points} fill="none" stroke={color} strokeWidth={1.5} />
      ))}
    </svg>
  );
}

// ── Flow Channel ─────────────────────────────────────────────────

type ChannelProps = {
  label: string;
  value: number | null | undefined;
  history: Array<number | null>;
};

function FlowChannel({ label, value, history }: ChannelProps) {
  const theme = useTheme();
  const isPositive = value != null && value > 0;
  const colorKey = flowColor(value);

  const resolveColor = () => {
    if (colorKey === 'error.main') return theme.palette.error.main;
    if (colorKey === 'success.main') return theme.palette.success.main;
    return theme.palette.text.secondary;
  };
  const color = resolveColor();

  return (
    <Box sx={{ flex: 1 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
        {label}
      </Typography>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography
          variant="h6"
          sx={{
            fontWeight: 700,
            color,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatYi(value)}
        </Typography>
        <MiniSparkline values={history} positive={isPositive} />
      </Stack>
    </Box>
  );
}

// ── Main Component ────────────────────────────────────────────────

type Props = {
  history: HsgtFlowHistoryItem[];
  loading: boolean;
  error: string;
};

export function MarketHsgtMiniCard({ history, loading, error }: Props) {
  const theme = useTheme();

  const today = history[history.length - 1] ?? null;
  const northHistory = history.map((d) => toYi(d.northMoney));
  const hgtHistory = history.map((d) => toYi(d.hgt));
  const sgtHistory = history.map((d) => toYi(d.sgt));

  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ pb: '16px !important' }}>
        {/* ── Header ── */}
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <Box
              sx={{
                width: 32,
                height: 32,
                borderRadius: 1.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: varAlpha(theme.vars.palette.warning.mainChannel, 0.1),
              }}
            >
              <Iconify icon="solar:wallet-bold" width={18} sx={{ color: 'warning.main' }} />
            </Box>
            <Typography variant="subtitle1" fontWeight={700}>
              北向资金
            </Typography>
          </Stack>

          <Box
            component={RouterLink}
            href="/market/money-flow"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              color: 'primary.main',
              fontSize: 12,
              textDecoration: 'none',
              '&:hover': { textDecoration: 'underline' },
            }}
          >
            查看详情
            <Iconify icon="solar:arrow-right-bold" width={14} />
          </Box>
        </Stack>

        {loading ? (
          <>
            <Skeleton variant="text" width="50%" height={40} />
            <Skeleton variant="text" width="100%" />
            <Skeleton variant="rectangular" height={4} sx={{ my: 1.5 }} />
            <Stack direction="row" spacing={2}>
              <Skeleton variant="text" width="50%" />
              <Skeleton variant="text" width="50%" />
            </Stack>
          </>
        ) : error ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {error}
          </Typography>
        ) : !today ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            暂无数据
          </Typography>
        ) : (
          <>
            {fmtTradeDate(today.tradeDate, 'YYYYMMDD', '') >= '20240819' && (
              <Typography color="text.secondary" variant="body2" sx={{ mb: 1 }}>
                自 2024-08-19 起，北向日净买入不再披露。
              </Typography>
            )}
            {/* ── Total North ── */}
            <Box sx={{ mb: 2 }}>
              <Typography
                variant="caption"
                sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}
              >
                北向净买入 {today.tradeDate && fmtTradeDate(today.tradeDate)}
              </Typography>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Typography
                  variant="h4"
                  fontWeight={700}
                  sx={{
                    color: flowColor(today.northMoney),
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {formatYi(today.northMoney)}
                </Typography>
                <MiniSparkline
                  values={northHistory}
                  positive={today.northMoney != null && today.northMoney > 0}
                />
              </Stack>
            </Box>

            <Divider sx={{ my: 1.5 }} />

            {/* ── Sub channels ── */}
            <Stack
              direction="row"
              spacing={2}
              divider={<Divider orientation="vertical" flexItem />}
            >
              <FlowChannel label="沪股通" value={today.hgt} history={hgtHistory} />
              <FlowChannel label="深股通" value={today.sgt} history={sgtHistory} />
            </Stack>

            <Typography
              variant="caption"
              sx={{ color: 'text.disabled', display: 'block', mt: 1.5, textAlign: 'right' }}
            >
              近{SPARKLINE_DAYS}日走势 · 单位：亿元
            </Typography>
          </>
        )}
      </CardContent>
    </Card>
  );
}
