import type { BacktestReportData } from 'src/api/report';

import { useMemo, useState } from 'react';

import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Divider from '@mui/material/Divider';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import TableContainer from '@mui/material/TableContainer';
import TablePagination from '@mui/material/TablePagination';

import { fNumber, fRatioPercent } from 'src/utils/format-number';

import { Label } from 'src/components/label';
import { Scrollbar } from 'src/components/scrollbar';
import {
  MonthlyReturnTable,
  type MonthlyReturns,
} from 'src/components/monthly-return-table/monthly-return-table';

import { ReportNavCurveChart, ReportDrawdownCurveChart } from './report-backtest-charts';

// ─── Sub-component: Metric Card ───────────────────────────────────────────────

type MetricCardProps = {
  label: string;
  value: string;
  color?: string;
};

function MetricCard({ label, value, color }: MetricCardProps) {
  return (
    <Card>
      <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
          {label}
        </Typography>
        <Typography variant="h5" sx={{ fontWeight: 700, color: color ?? 'text.primary' }}>
          {value}
        </Typography>
      </CardContent>
    </Card>
  );
}

function pctColor(v: number | null, invert?: boolean): string | undefined {
  if (v == null) return undefined;
  if (invert) return v < 0 ? 'success.main' : 'error.main';
  return v >= 0 ? 'error.main' : 'success.main';
}

function pctStr(v: number | null): string {
  if (v == null) return '-';
  return `${v >= 0 ? '+' : ''}${fRatioPercent(v)}`;
}

// ─── Sub-component: Monthly Returns Heatmap ──────────────────────────────────

function ReportMonthlyReturns({ rows }: { rows: BacktestReportData['monthlyReturns'] }) {
  const data = useMemo(() => {
    const map: MonthlyReturns = {};
    for (const row of rows) {
      const [year, month] = row.month.split('-');
      (map[year] ??= {})[month] = row.return;
    }
    return map;
  }, [rows]);
  return <MonthlyReturnTable data={data} />;
}

// ─── Sub-component: Trades Table ─────────────────────────────────────────────

type TradesTableProps = {
  trades: BacktestReportData['trades'];
};

function TradesTable({ trades }: TradesTableProps) {
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  const slice = trades.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

  return (
    <Card>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
          交易明细
        </Typography>
        <Scrollbar>
          <TableContainer>
            <Table size="small" sx={{ minWidth: 860 }}>
              <TableHead>
                <TableRow>
                  <TableCell>日期</TableCell>
                  <TableCell>代码</TableCell>
                  <TableCell>名称</TableCell>
                  <TableCell>方向</TableCell>
                  <TableCell align="right">成交价</TableCell>
                  <TableCell align="right">数量（股）</TableCell>
                  <TableCell align="right">成交额</TableCell>
                  <TableCell align="right">盈亏</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {slice.map((t, idx) => (
                  <TableRow key={idx} hover>
                    <TableCell>
                      <Typography variant="caption">{t.date}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption">{t.tsCode}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption">{t.name ?? '-'}</Typography>
                    </TableCell>
                    <TableCell>
                      <Label color={t.direction === 'BUY' ? 'error' : 'success'} variant="soft">
                        {t.direction === 'BUY' ? '买入' : '卖出'}
                      </Label>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="caption">{t.price.toFixed(2)}</Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="caption">{fNumber(t.quantity)}</Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="caption">{fNumber(Math.round(t.amount))}</Typography>
                    </TableCell>
                    <TableCell align="right">
                      {t.pnl != null ? (
                        <Typography
                          variant="caption"
                          sx={{
                            color: t.pnl >= 0 ? 'error.main' : 'success.main',
                            fontWeight: 600,
                          }}
                        >
                          {t.pnl >= 0 ? '+' : ''}
                          {fNumber(Math.round(t.pnl))}
                        </Typography>
                      ) : (
                        <Typography variant="caption" sx={{ color: 'text.disabled' }}>
                          -
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {slice.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 4 }}>
                      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                        暂无交易记录
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Scrollbar>
        <TablePagination
          component="div"
          count={trades.length}
          page={page}
          rowsPerPage={rowsPerPage}
          rowsPerPageOptions={[10, 20, 50]}
          onPageChange={(_, p) => setPage(p)}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(Number(e.target.value));
            setPage(0);
          }}
        />
      </CardContent>
    </Card>
  );
}

// ─── Sub-component: End Positions Table ──────────────────────────────────────

type PositionsTableProps = {
  positions: BacktestReportData['endPositions'];
};

function PositionsTable({ positions }: PositionsTableProps) {
  return (
    <Card>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
          期末持仓
        </Typography>
        {positions.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            暂无持仓
          </Typography>
        ) : (
          <Scrollbar>
            <TableContainer>
              <Table size="small" sx={{ minWidth: 700 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>代码</TableCell>
                    <TableCell>名称</TableCell>
                    <TableCell align="right">数量（股）</TableCell>
                    <TableCell align="right">成本价</TableCell>
                    <TableCell align="right">市值</TableCell>
                    <TableCell align="right">权重</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {positions.map((pos, idx) => (
                    <TableRow key={idx} hover>
                      <TableCell>
                        <Typography variant="caption">{pos.tsCode}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption">{pos.name ?? '-'}</Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="caption">{fNumber(pos.quantity)}</Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="caption">
                          {pos.avgCost == null ? '-' : pos.avgCost.toFixed(2)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="caption">
                          {pos.marketValue == null ? '-' : fNumber(Math.round(pos.marketValue))}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="caption">
                          {pos.weight == null ? '-' : fRatioPercent(pos.weight)}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Scrollbar>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

type BacktestReportViewerProps = {
  data: BacktestReportData;
};

export function BacktestReportViewer({ data }: BacktestReportViewerProps) {
  const { strategy, metrics, navCurve, drawdownCurve, monthlyReturns, trades, endPositions } = data;

  return (
    <Stack spacing={3}>
      {/* Strategy info */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
            {strategy.name}
          </Typography>
          {strategy.description && (
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
              {strategy.description}
            </Typography>
          )}
          {Object.keys(strategy.params).length > 0 && (
            <>
              <Divider sx={{ my: 1.5 }} />
              <Stack direction="row" flexWrap="wrap" gap={1}>
                {Object.entries(strategy.params).map(([k, v]) => (
                  <Chip key={k} label={`${k}: ${String(v)}`} size="small" variant="outlined" />
                ))}
              </Stack>
            </>
          )}
        </CardContent>
      </Card>

      {/* Metrics */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}>
          <MetricCard
            label="总收益率"
            value={pctStr(metrics.totalReturn)}
            color={pctColor(metrics.totalReturn)}
          />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}>
          <MetricCard
            label="年化收益率"
            value={pctStr(metrics.annualReturn)}
            color={pctColor(metrics.annualReturn)}
          />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}>
          <MetricCard
            label="夏普比率"
            value={metrics.sharpe == null ? '-' : metrics.sharpe.toFixed(2)}
          />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}>
          <MetricCard
            label="最大回撤"
            value={pctStr(metrics.maxDrawdown)}
            color={pctColor(metrics.maxDrawdown, true)}
          />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}>
          <MetricCard
            label="胜率"
            value={metrics.winRate == null ? '-' : fRatioPercent(metrics.winRate)}
          />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}>
          <MetricCard
            label="盈亏比"
            value={metrics.profitLossRatio == null ? '-' : metrics.profitLossRatio.toFixed(2)}
          />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}>
          <MetricCard
            label="交易次数"
            value={metrics.tradeCount == null ? '-' : String(metrics.tradeCount)}
          />
        </Grid>
        {metrics.calmarRatio != null && (
          <Grid size={{ xs: 6, sm: 4, md: 3 }}>
            <MetricCard label="卡尔玛比率" value={metrics.calmarRatio.toFixed(2)} />
          </Grid>
        )}
        {metrics.sortinoRatio != null && (
          <Grid size={{ xs: 6, sm: 4, md: 3 }}>
            <MetricCard label="索提诺比率" value={metrics.sortinoRatio.toFixed(2)} />
          </Grid>
        )}
      </Grid>

      {/* Charts */}
      <ReportNavCurveChart points={navCurve} />
      <ReportDrawdownCurveChart points={drawdownCurve} />
      <ReportMonthlyReturns rows={monthlyReturns} />

      {/* Tables */}
      <TradesTable trades={trades} />
      <PositionsTable positions={endPositions} />
    </Stack>
  );
}
