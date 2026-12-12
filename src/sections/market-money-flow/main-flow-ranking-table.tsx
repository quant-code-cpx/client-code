import type { MainFlowRankingItem, MainFlowRankingResponse } from 'src/api/market';

import { useRef, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import ToggleButton from '@mui/material/ToggleButton';
import TableContainer from '@mui/material/TableContainer';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { fPctChg, fWanYuan } from 'src/utils/format-number';

import { fetchMainFlowRanking } from 'src/api/market';

import { Scrollbar } from 'src/components/scrollbar';

import { MiniTierBar } from './mini-tier-bar';
import { StockFlowDetailDialog } from './stock-flow-detail-dialog';

// ----------------------------------------------------------------------

type SortBy = 'main_net_inflow' | 'elg_net_inflow' | 'lg_net_inflow' | 'pct_chg';
type FlowDir = 'inflow' | 'outflow' | 'dual';

const TOP_N_OPTIONS = [20, 50, 100] as const;

const SORT_OPTIONS: Array<{ value: SortBy; label: string }> = [
  { value: 'main_net_inflow', label: '主力净流入' },
  { value: 'elg_net_inflow', label: '超大单' },
  { value: 'lg_net_inflow', label: '大单' },
  { value: 'pct_chg', label: '涨跌幅' },
];

const DIR_OPTIONS: Array<{ value: FlowDir; label: string }> = [
  { value: 'inflow', label: '净流入' },
  { value: 'outflow', label: '净流出' },
  { value: 'dual', label: '双榜' },
];

function flowColor(value: number | null): 'error.main' | 'success.main' | 'text.secondary' {
  if (value == null) return 'text.secondary';
  if (value > 0) return 'error.main';
  if (value < 0) return 'success.main';
  return 'text.secondary';
}

const METRICS = {
  main_net_inflow: { field: 'mainNetInflow', label: '主力' },
  elg_net_inflow: { field: 'elgNetInflow', label: '超大单' },
  lg_net_inflow: { field: 'lgNetInflow', label: '大单' },
  pct_chg: { field: 'pctChg', label: '' },
} as const;

type FlowTableProps = {
  title: string;
  rows: MainFlowRankingItem[];
  onRowClick: (item: MainFlowRankingItem) => void;
  selectedCode: string | null;
  compact?: boolean;
  localSortNote?: number;
  scrollResetKey?: unknown;
};

function FlowTable({
  title,
  rows,
  onRowClick,
  selectedCode,
  compact,
  localSortNote,
  scrollResetKey,
}: FlowTableProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [scrollResetKey]);

  return (
    <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', pb: '0 !important' }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{ mb: 1.5, flexShrink: 0 }}
        >
          <Typography variant="h6">{title}</Typography>
          {!!localSortNote && (
            <Typography variant="caption" sx={{ color: 'text.disabled' }}>
              ※ 本地排序（仅含返回的 {localSortNote} 条）
            </Typography>
          )}
        </Stack>
        <Scrollbar ref={scrollRef} sx={{ flex: 1, maxHeight: 520 }}>
          <TableContainer>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>#</TableCell>
                  {!compact && <TableCell>代码</TableCell>}
                  <TableCell>名称</TableCell>
                  {!compact && <TableCell>行业</TableCell>}
                  <TableCell align="right">主力净流入</TableCell>
                  <TableCell align="right">超大单</TableCell>
                  <TableCell align="right">大单</TableCell>
                  <TableCell align="right">涨跌幅</TableCell>
                  <TableCell align="right" sx={{ minWidth: 80 }}>
                    分层
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row, idx) => {
                  const isSelected = row.tsCode === selectedCode;
                  return (
                    <TableRow
                      key={row.tsCode}
                      hover
                      selected={isSelected}
                      role="button"
                      tabIndex={0}
                      aria-label={`查看 ${row.name} 资金流详情`}
                      onClick={() => onRowClick(row)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' && event.key !== ' ') return;
                        event.preventDefault();
                        onRowClick(row);
                      }}
                      sx={{
                        cursor: 'pointer',
                        '&:focus-visible': {
                          outline: '2px solid',
                          outlineColor: 'primary.main',
                          outlineOffset: -2,
                        },
                      }}
                    >
                      <TableCell>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {idx + 1}
                        </Typography>
                      </TableCell>
                      {!compact && (
                        <TableCell>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {row.tsCode}
                          </Typography>
                        </TableCell>
                      )}
                      <TableCell>
                        <Typography variant="body2" fontWeight="fontWeightMedium">
                          {row.name}
                        </Typography>
                      </TableCell>
                      {!compact && (
                        <TableCell>
                          <Chip
                            label={row.industry ?? '-'}
                            size="small"
                            sx={{ height: 20, fontSize: 12, opacity: 0.75 }}
                          />
                        </TableCell>
                      )}
                      <TableCell align="right">
                        <Typography
                          variant="body2"
                          fontWeight="fontWeightMedium"
                          sx={{ color: flowColor(row.mainNetInflow) }}
                        >
                          {fWanYuan(row.mainNetInflow)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" sx={{ color: flowColor(row.elgNetInflow) }}>
                          {fWanYuan(row.elgNetInflow)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" sx={{ color: flowColor(row.lgNetInflow) }}>
                          {fWanYuan(row.lgNetInflow)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" sx={{ color: flowColor(row.pctChg) }}>
                          {fPctChg(row.pctChg)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <MiniTierBar
                          elg={row.elgNetInflow}
                          lg={row.lgNetInflow}
                          md={row.mdNetInflow ?? 0}
                          sm={row.smNetInflow ?? 0}
                          unit="万"
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
                {rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={compact ? 7 : 9} align="center">
                      <Typography variant="body2" sx={{ color: 'text.secondary', py: 2 }}>
                        暂无数据
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Scrollbar>
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------------

type Props = {
  tradeDate?: string;
};

export function MainFlowRankingTable({ tradeDate }: Props) {
  const [topN, setTopN] = useState<20 | 50 | 100>(20);
  const [sortBy, setSortBy] = useState<SortBy>('main_net_inflow');
  const [flowDir, setFlowDir] = useState<FlowDir>('dual');
  const [rawRes, setRawRes] = useState<MainFlowRankingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [dialogStock, setDialogStock] = useState<MainFlowRankingItem | null>(null);

  // sortBy 变化时重新请求（后端支持 sort_by 后自动生效）
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setDialogStock(null);
    setRawRes(null);

    fetchMainFlowRanking({
      trade_date: tradeDate,
      sort_by: sortBy,
      dual: true,
      limit: 100,
    })
      .then((res) => {
        if (!cancelled) setRawRes(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '加载个股资金榜失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tradeDate, sortBy, attempt]);

  const { field, label } = METRICS[sortBy];
  const localRows = rawRes && 'data' in rawRes ? rawRes.data : null;
  const positive = sortBy === 'pct_chg' ? '涨幅' : '净流入';
  const negative = sortBy === 'pct_chg' ? '跌幅' : '净流出';
  const isLocalSort = localRows?.length ?? 0;
  const rank = (rows: MainFlowRankingItem[], direction: 1 | -1) =>
    rows
      .filter((row) => row[field] != null && row[field] * direction > 0)
      .sort((a, b) => ((b[field] ?? 0) - (a[field] ?? 0)) * direction)
      .slice(0, topN);
  const inflowRows = rank(
    rawRes && 'topInflow' in rawRes ? rawRes.topInflow : (localRows ?? []),
    1
  );
  const outflowRows = rank(
    rawRes && 'topOutflow' in rawRes ? rawRes.topOutflow : (localRows ?? []),
    -1
  );

  const handleRowClick = (item: MainFlowRankingItem) => {
    setDialogStock(item);
  };

  const isDual = flowDir === 'dual';

  if (error)
    return (
      <Alert
        severity="error"
        action={<Button onClick={() => setAttempt((n) => n + 1)}>重试</Button>}
      >
        {error}
      </Alert>
    );

  return (
    <>
      {/* 工具栏 */}
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ py: 1.5, '&:last-child': { pb: '12px !important' } }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            alignItems={{ sm: 'center' }}
            spacing={1.5}
            flexWrap="wrap"
            useFlexGap
          >
            <Stack direction="row" alignItems="center" spacing={1}>
              <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                Top N
              </Typography>
              <ToggleButtonGroup
                exclusive
                value={topN}
                size="small"
                onChange={(_, v) => {
                  if (v != null) setTopN(v);
                }}
              >
                {TOP_N_OPTIONS.map((n) => (
                  <ToggleButton key={n} value={n}>
                    {n}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Stack>

            <Stack direction="row" alignItems="center" spacing={1}>
              <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                排序
              </Typography>
              <ToggleButtonGroup
                exclusive
                value={sortBy}
                size="small"
                onChange={(_, v) => {
                  if (v != null) setSortBy(v);
                }}
              >
                {SORT_OPTIONS.map((opt) => (
                  <ToggleButton key={opt.value} value={opt.value}>
                    {opt.label}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Stack>

            <Stack direction="row" alignItems="center" spacing={1}>
              <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                {sortBy === 'pct_chg' ? '方向' : '流向'}
              </Typography>
              <ToggleButtonGroup
                exclusive
                value={flowDir}
                size="small"
                onChange={(_, v) => {
                  if (v != null) setFlowDir(v);
                }}
              >
                {DIR_OPTIONS.map((opt) => (
                  <ToggleButton key={opt.value} value={opt.value}>
                    {opt.value === 'inflow'
                      ? positive
                      : opt.value === 'outflow'
                        ? negative
                        : opt.label}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Stack>

            <Box sx={{ flex: 1 }} />
          </Stack>
        </CardContent>
      </Card>

      {/* 表格区 */}
      {loading ? (
        <Skeleton variant="rectangular" height={400} />
      ) : isDual ? (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 6 }}>
            <FlowTable
              title={`${label}${positive} Top ${topN}`}
              rows={inflowRows}
              onRowClick={handleRowClick}
              selectedCode={dialogStock?.tsCode ?? null}
              compact
              localSortNote={isLocalSort}
              scrollResetKey={`${topN}-${sortBy}`}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <FlowTable
              title={`${label}${negative} Top ${topN}`}
              rows={outflowRows}
              onRowClick={handleRowClick}
              selectedCode={dialogStock?.tsCode ?? null}
              compact
              localSortNote={isLocalSort}
              scrollResetKey={`${topN}-${sortBy}`}
            />
          </Grid>
        </Grid>
      ) : (
        <FlowTable
          title={
            flowDir === 'inflow'
              ? `${label}${positive} Top ${topN}`
              : `${label}${negative} Top ${topN}`
          }
          rows={flowDir === 'inflow' ? inflowRows : outflowRows}
          onRowClick={handleRowClick}
          selectedCode={dialogStock?.tsCode ?? null}
          compact={false}
          localSortNote={isLocalSort}
          scrollResetKey={`${topN}-${sortBy}`}
        />
      )}

      {dialogStock != null && (
        <StockFlowDetailDialog
          open
          tradeDate={tradeDate}
          tsCode={dialogStock.tsCode}
          stockName={dialogStock.name ?? dialogStock.tsCode}
          onClose={() => setDialogStock(null)}
        />
      )}
    </>
  );
}
