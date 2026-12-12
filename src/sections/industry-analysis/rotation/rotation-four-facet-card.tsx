import type { FlowAnalysisItem, MomentumRankingItem, SectorValuationItem } from 'src/api/market';

import { useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Table from '@mui/material/Table';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Skeleton from '@mui/material/Skeleton';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import TableContainer from '@mui/material/TableContainer';

import { periodToDays } from 'src/utils/format-time';
import { getAShareReturnTextColor } from 'src/utils/market-color';
import { yuanToYi, fSignedFlowYi } from 'src/utils/format-number';

import {
  fetchFlowAnalysis,
  fetchMomentumRanking,
  fetchSectorValuation,
  fetchReturnComparison,
} from 'src/api/market';

import { Iconify } from 'src/components/iconify';

import { rankMomentum } from './momentum-ranking';

// ----------------------------------------------------------------------

type Props = {
  tradeDate?: string;
  period?: string;
  onSectorClick?: (name: string) => void;
  refreshKey?: number;
};

// ----------------------------------------------------------------------

export function RotationFourFacetCard({ tradeDate, period, onSectorClick, refreshKey }: Props) {
  const [momentum, setMomentum] = useState<MomentumRankingItem[]>([]);
  const [returns, setReturns] = useState<Array<{ name: string; cumReturn: number | null }>>([]);
  const [flows, setFlows] = useState<FlowAnalysisItem[]>([]);
  const [valuation, setValuation] = useState<SectorValuationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({ momentum: '', returns: '', flows: '', valuation: '' });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrors({ momentum: '', returns: '', flows: '', valuation: '' });
    const periodDays = period ? periodToDays(period) : undefined;

    Promise.allSettled([
      fetchMomentumRanking({ trade_date: tradeDate, order: 'desc', limit: 10 }),
      fetchReturnComparison({
        trade_date: tradeDate,
        periods: periodDays ? [periodDays] : undefined,
        sort_period: periodDays,
        order: 'desc',
      }),
      fetchFlowAnalysis({
        trade_date: tradeDate,
        days: periodDays,
        sort_by: 'cumulative_net',
        order: 'desc',
        limit: 10,
      }),
      fetchSectorValuation({
        trade_date: tradeDate,
        sort_by: 'pe_percentile_1y',
        order: 'asc',
      }),
    ])
      .then(([momResult, returnResult, flowResult, valuationResult]) => {
        if (cancelled) return;
        setMomentum(momResult.status === 'fulfilled' ? (momResult.value?.rankings ?? []) : []);
        const sectors =
          returnResult.status === 'fulfilled' ? (returnResult.value?.sectors ?? []) : [];
        setReturns(
          sectors.map((s) => ({
            name: s.name,
            cumReturn: s.data.length > 0 ? s.data[s.data.length - 1].cumReturn : null,
          }))
        );
        setFlows(flowResult.status === 'fulfilled' ? (flowResult.value?.flows ?? []) : []);
        setValuation(
          valuationResult.status === 'fulfilled' ? (valuationResult.value?.sectors ?? []) : []
        );
        setErrors({
          momentum: momResult.status === 'rejected' ? '动量数据加载失败' : '',
          returns: returnResult.status === 'rejected' ? '收益数据加载失败' : '',
          flows: flowResult.status === 'rejected' ? '资金数据加载失败' : '',
          valuation: valuationResult.status === 'rejected' ? '估值数据加载失败' : '',
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tradeDate, period, refreshKey]);

  const pctColor = (v: number) => (v >= 0 ? 'error.main' : 'success.main');
  const fmtPct = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;

  const topMomentum = rankMomentum(momentum).slice(0, 10);
  const topReturns = returns
    .filter((item): item is { name: string; cumReturn: number } => item.cumReturn != null)
    .sort((a, b) => b.cumReturn - a.cumReturn)
    .slice(0, 10);
  const topFlows = flows
    .filter((item) => Number.isFinite(item.netInflowYuan))
    .sort((a, b) => b.netInflowYuan - a.netInflowYuan)
    .slice(0, 10);
  const topValuation = valuation
    .filter(
      (item): item is SectorValuationItem & { pePercentile: number } => item.pePercentile != null
    )
    .sort((a, b) => a.pePercentile - b.pePercentile)
    .slice(0, 10);

  if (loading) {
    return <Skeleton variant="rectangular" height={300} sx={{ borderRadius: 2 }} />;
  }

  return (
    <Box
      sx={{
        borderRadius: 2,
        border: `1px solid`,
        borderColor: 'divider',
        bgcolor: 'background.paper',
        overflow: 'hidden',
      }}
    >
      <Grid container>
        {/* Momentum */}
        <FacetColumn
          title="动量 Top 10"
          tooltip="动量评分 = 多周期收益率加权排名，值越高代表近期趋势越强"
          error={errors.momentum}
        >
          <MiniTable empty={topMomentum.length === 0}>
            {topMomentum.map((item) => (
              <MiniRow
                key={item.name}
                name={item.name}
                value={item.momentum.toFixed(2)}
                color="text.primary"
                onClick={onSectorClick ? () => onSectorClick(item.name) : undefined}
              />
            ))}
          </MiniTable>
        </FacetColumn>

        {/* Returns */}
        <FacetColumn title="收益 Top 10" tooltip="选定周期内的累计收益率" error={errors.returns}>
          <MiniTable empty={topReturns.length === 0}>
            {topReturns.map((item) => (
              <MiniRow
                key={item.name}
                name={item.name}
                value={fmtPct(item.cumReturn)}
                color={pctColor(item.cumReturn)}
                onClick={onSectorClick ? () => onSectorClick(item.name) : undefined}
              />
            ))}
          </MiniTable>
        </FacetColumn>

        {/* Flow */}
        <FacetColumn
          title="资金 Top 10"
          tooltip="选定周期内的累计净流入金额（亿元）"
          error={errors.flows}
        >
          <MiniTable empty={topFlows.length === 0}>
            {topFlows.map((item) => (
              <MiniRow
                key={item.name}
                name={item.name}
                value={fSignedFlowYi(yuanToYi(item.netInflowYuan))}
                color={getAShareReturnTextColor(item.netInflowYuan)}
                onClick={onSectorClick ? () => onSectorClick(item.name) : undefined}
              />
            ))}
          </MiniTable>
        </FacetColumn>

        {/* Valuation */}
        <FacetColumn
          title="估值低位 Top 10"
          tooltip="PE TTM 分位数越低代表估值越便宜（1 年窗口）"
          error={errors.valuation}
        >
          <MiniTable empty={topValuation.length === 0} emptyLabel="暂无估值分位数据">
            {topValuation.map((item) => (
              <MiniRow
                key={item.name}
                name={item.name}
                value={`${item.pePercentile.toFixed(1)}%`}
                color={
                  item.pePercentile <= 30
                    ? 'success.main'
                    : item.pePercentile <= 70
                      ? 'warning.main'
                      : 'error.main'
                }
                onClick={onSectorClick ? () => onSectorClick(item.name) : undefined}
              />
            ))}
          </MiniTable>
        </FacetColumn>
      </Grid>
    </Box>
  );
}

// ── Internal mini components ────────────────────────────────────

function FacetColumn({
  title,
  tooltip,
  error,
  children,
}: {
  title: string;
  tooltip: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <Grid size={{ xs: 12, sm: 6, md: 3 }}>
      <Box
        sx={{ height: '100%', borderRight: { md: `1px solid` }, borderColor: { md: 'divider' } }}
      >
        <Stack direction="row" alignItems="center" spacing={0.5} sx={{ mb: 1, px: 1, pt: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            {title}
          </Typography>
          <Tooltip title={<Typography variant="caption">{tooltip}</Typography>} arrow>
            <IconButton size="small" aria-label={`${title}说明`} sx={{ color: 'text.secondary' }}>
              <Iconify icon="solar:question-circle-bold" width={14} />
            </IconButton>
          </Tooltip>
        </Stack>
        {error ? (
          <Typography variant="caption" color="error" sx={{ display: 'block', px: 1, py: 2 }}>
            {error}
          </Typography>
        ) : (
          children
        )}
      </Box>
    </Grid>
  );
}

function MiniTable({
  children,
  empty,
  emptyLabel = '暂无数据',
}: {
  children: React.ReactNode;
  empty: boolean;
  emptyLabel?: string;
}) {
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell sx={{ py: 0.5, px: 1, fontSize: 12, borderBottomColor: 'divider' }}>
              行业
            </TableCell>
            <TableCell
              align="right"
              sx={{ py: 0.5, px: 1, fontSize: 12, borderBottomColor: 'divider' }}
            >
              数值
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {empty ? (
            <TableRow>
              <TableCell colSpan={2} sx={{ py: 2, px: 1, borderBottom: 0 }}>
                <Typography variant="caption" color="text.disabled">
                  {emptyLabel}
                </Typography>
              </TableCell>
            </TableRow>
          ) : (
            children
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function MiniRow({
  name,
  value,
  color,
  onClick,
}: {
  name: string;
  value: string;
  color: string;
  onClick?: () => void;
}) {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLTableRowElement>) => {
    if (!onClick || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    onClick();
  };

  return (
    <TableRow
      hover={Boolean(onClick)}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `查看 ${name} 行业详情` : undefined}
      onKeyDown={onClick ? handleKeyDown : undefined}
      sx={{
        height: 40,
        cursor: onClick ? 'pointer' : 'default',
        '&:focus-visible': {
          outline: '2px solid',
          outlineColor: 'primary.main',
          outlineOffset: -2,
        },
      }}
      onClick={onClick}
    >
      <TableCell
        sx={{
          py: 0.25,
          px: 1,
          fontSize: 12,
          maxWidth: 100,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        <Tooltip title={name} arrow placement="top">
          <span>{name}</span>
        </Tooltip>
      </TableCell>
      <TableCell
        align="right"
        sx={{
          py: 0.25,
          px: 1,
          fontSize: 12,
          color,
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </TableCell>
    </TableRow>
  );
}
