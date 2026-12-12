import type {
  BacktestTradeItem,
  BacktestEquityPoint,
  BacktestPositionItem,
  BacktestRebalanceLogItem,
  BacktestRunDetailResponse,
} from 'src/api/backtest';

import dayjs from 'dayjs';
import { useParams } from 'react-router-dom';
import { useRef, useState, useEffect, useCallback } from 'react';

import Tab from '@mui/material/Tab';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Tabs from '@mui/material/Tabs';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { useRouter } from 'src/routes/hooks';

import { DashboardContent } from 'src/layouts/dashboard';
import {
  cancelRun,
  getRunDetail,
  getRunEquity,
  getRunTrades,
  getRunPositions,
  getRunRebalanceLogs,
} from 'src/api/backtest';

import { Iconify } from 'src/components/iconify';
import { DatePicker } from 'src/components/date-picker';

import { ReportGenerateDialog } from 'src/sections/report/report-generate-dialog';

import { buildCopyState } from '../utils/copied-run';
import { useBacktestJob } from '../hooks/use-backtest-job';
import { BacktestMetricsGrid } from '../backtest-metrics-grid';
import { BacktestEquityChart } from '../backtest-equity-chart';
import { BacktestTradesTable } from '../backtest-trades-table';
import { BacktestDetailHeader } from '../backtest-detail-header';
import { BacktestConfigDrawer } from '../backtest-config-drawer';
import { BacktestDrawdownChart } from '../backtest-drawdown-chart';
import { BacktestProgressBanner } from '../backtest-progress-banner';
import { BacktestPositionsTable } from '../backtest-positions-table';
import { BacktestRebalanceLogTable } from '../backtest-rebalance-log-table';
import { BacktestMonthlyReturnTable } from '../backtest-monthly-return-table';
import { BacktestAdvancedAnalysisTab } from './backtest-advanced-analysis-tab';
import { BacktestReproducibilityAlert } from '../backtest-reproducibility-alert';
import { BacktestApplyPortfolioDialog } from '../backtest-apply-portfolio-dialog';

// ----------------------------------------------------------------------

type TabValue = 'trades' | 'positions' | 'logs' | 'config' | 'advanced';

const TABS: Array<{ value: TabValue; label: string }> = [
  { value: 'trades', label: '交易明细' },
  { value: 'positions', label: '持仓快照' },
  { value: 'logs', label: '调仓日志' },
  { value: 'config', label: '运行配置' },
  { value: 'advanced', label: '高级分析' },
];

// ----------------------------------------------------------------------

export function BacktestRunDetailView() {
  const { runId } = useParams<{ runId: string }>();
  const router = useRouter();

  const [detail, setDetail] = useState<BacktestRunDetailResponse | null>(null);
  const [equity, setEquity] = useState<BacktestEquityPoint[]>([]);
  const [trades, setTrades] = useState<BacktestTradeItem[]>([]);
  const [tradesTotal, setTradesTotal] = useState(0);
  const [tradesPage, setTradesPage] = useState(0);
  const [tradesPageSize, setTradesPageSize] = useState(50);
  const [positions, setPositions] = useState<BacktestPositionItem[]>([]);
  const [positionDate, setPositionDate] = useState('');
  const [rebalanceLogs, setRebalanceLogs] = useState<BacktestRebalanceLogItem[]>([]);
  const [tab, setTab] = useState<TabValue>('trades');

  const [loadingDetail, setLoadingDetail] = useState(true);
  const [loadingEquity, setLoadingEquity] = useState(false);
  const [loadingTrades, setLoadingTrades] = useState(false);
  const [loadingPositions, setLoadingPositions] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [applyDialogOpen, setApplyDialogOpen] = useState(false);
  const [applySnackbar, setApplySnackbar] = useState('');

  const [requestedDate, setRequestedDate] = useState('');
  const [tabError, setTabError] = useState('');
  const [retryVersion, setRetryVersion] = useState(0);
  const detailVersion = useRef(0);

  // Load main detail + equity
  const loadDetail = useCallback(async () => {
    const version = ++detailVersion.current;
    if (!runId) {
      setLoadingDetail(false);
      return;
    }
    setLoadingDetail(true);
    setError('');
    try {
      const d = await getRunDetail(runId);
      if (detailVersion.current !== version) return;
      if (!d) throw new Error('未找到回测任务');
      setDetail(d);

      // Load equity after detail
      if (d.status === 'COMPLETED' || d.status === 'RUNNING') {
        setLoadingEquity(true);
        try {
          const eq = await getRunEquity(runId);
          if (detailVersion.current === version) setEquity(eq.points ?? []);
        } catch {
          if (detailVersion.current === version && d.status === 'COMPLETED')
            setError('净值曲线加载失败，请重试');
        } finally {
          if (detailVersion.current === version) setLoadingEquity(false);
        }
      }
    } catch (err) {
      if (detailVersion.current === version)
        setError(err instanceof Error ? err.message : '获取回测详情失败');
    } finally {
      if (detailVersion.current === version) setLoadingDetail(false);
    }
  }, [runId]);

  useEffect(() => {
    setDetail(null);
    setEquity([]);
    setLoadingEquity(false);
    setPositionDate('');
    setRequestedDate('');
    setTradesPage(0);
    void loadDetail();
    return () => {
      detailVersion.current += 1;
    };
  }, [loadDetail]);

  useEffect(() => {
    if (detail?.status !== 'CANCEL_REQUESTED' || loadingDetail) return undefined;
    const timer = window.setTimeout(() => void loadDetail(), 5000);
    return () => window.clearTimeout(timer);
  }, [detail?.status, loadingDetail, loadDetail]);

  // WebSocket subscription for running jobs
  useBacktestJob(detail?.jobId, {
    onReconnect: loadDetail,
    onProgress: (evt) => {
      setDetail((prev) => (prev ? { ...prev, progress: evt.progress } : prev));
    },
    onCompleted: () => {
      // Reload everything once complete
      loadDetail();
    },
    onFailed: (evt) => {
      setDetail((prev) => (prev ? { ...prev, status: 'FAILED', failedReason: evt.reason } : prev));
    },
  });

  const completed = detail?.runId === runId && detail?.status === 'COMPLETED';
  useEffect(() => {
    if (!runId || !completed) return undefined;
    let active = true;
    setTabError('');
    const load = async () => {
      try {
        if (tab === 'trades') {
          setLoadingTrades(true);
          setTrades([]);
          const res = await getRunTrades(runId, tradesPage + 1, tradesPageSize);
          if (!active) return;
          setTrades(res.items);
          setTradesTotal(res.total);
        } else if (tab === 'positions') {
          setLoadingPositions(true);
          setPositions([]);
          setPositionDate(requestedDate);
          const res = requestedDate
            ? await getRunPositions(runId, requestedDate.replace(/-/g, ''))
            : await getRunPositions(runId);
          if (!active) return;
          setPositions(res.items);
          setPositionDate(res.tradeDate || requestedDate);
        } else if (tab === 'logs') {
          setLoadingLogs(true);
          setRebalanceLogs([]);
          const res = await getRunRebalanceLogs(runId);
          if (active) setRebalanceLogs(res.items);
        }
      } catch (err) {
        if (active) setTabError(err instanceof Error ? err.message : '数据加载失败');
      } finally {
        if (active) {
          setLoadingLogs(false);
          setLoadingPositions(false);
          setLoadingTrades(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [completed, requestedDate, retryVersion, runId, tab, tradesPage, tradesPageSize]);

  const handleCancel = useCallback(async () => {
    if (!runId) return;
    setCancelling(true);
    try {
      await cancelRun(runId);
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : '取消失败');
    } finally {
      setCancelling(false);
    }
  }, [runId, loadDetail]);

  const handleCopy = useCallback(() => {
    if (!detail) return;
    router.push('/backtest', {
      state: buildCopyState(detail),
    });
  }, [detail, router]);

  // ── Render ─────────────────────────────────────────────────────────────

  if (loadingDetail && !detail) {
    return (
      <DashboardContent>
        <Skeleton height={60} sx={{ mb: 1 }} />
        <Skeleton height={30} width="60%" sx={{ mb: 3 }} />
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 2, mb: 3 }}>
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} height={90} variant="rounded" />
          ))}
        </Box>
        <Skeleton height={300} variant="rounded" />
      </DashboardContent>
    );
  }

  if (!detail) {
    return (
      <DashboardContent>
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={loadDetail}>
              重试
            </Button>
          }
        >
          {error || '未找到回测任务'}
        </Alert>
      </DashboardContent>
    );
  }

  return (
    <DashboardContent>
      {/* Header */}
      <Box
        sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}
      >
        <Box sx={{ flex: 1 }}>
          <BacktestDetailHeader
            detail={detail}
            onCancel={handleCancel}
            onCopy={handleCopy}
            cancelling={cancelling}
            onGenerateReport={() => setReportDialogOpen(true)}
          />
        </Box>
        {detail.status === 'COMPLETED' && (
          <Button
            variant="outlined"
            startIcon={<Iconify icon="solar:import-bold" />}
            onClick={() => setApplyDialogOpen(true)}
            sx={{ mt: 1, whiteSpace: 'nowrap' }}
          >
            导入组合
          </Button>
        )}
      </Box>

      <BacktestReproducibilityAlert
        engineVersion={detail.engineVersion}
        dataContractVersion={detail.dataContractVersion}
        universePolicyVersion={detail.universePolicyVersion}
        financialAsOfPolicyVersion={detail.financialAsOfPolicyVersion}
        adjustmentPolicyVersion={detail.adjustmentPolicyVersion}
        reproducibilityStatus={detail.reproducibilityStatus}
        reproducibilityManifest={detail.reproducibilityManifest}
        qualityFlags={detail.qualityFlags}
      />

      {/* Progress banner */}
      {(detail.status === 'QUEUED' || detail.status === 'RUNNING') && (
        <Box sx={{ mt: 3 }}>
          <BacktestProgressBanner detail={detail} />
        </Box>
      )}

      {/* Failed reason */}
      {detail.status === 'FAILED' && detail.failedReason && (
        <Alert severity="error" sx={{ mt: 3 }}>
          回测失败：{detail.failedReason}
        </Alert>
      )}

      {error && (
        <Alert
          severity="error"
          sx={{ mt: 3 }}
          action={
            <Button color="inherit" onClick={loadDetail}>
              刷新详情
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      {/* Metrics grid */}
      {detail.summary && (
        <Box sx={{ mt: 4 }}>
          <BacktestMetricsGrid summary={detail.summary} />
        </Box>
      )}

      {/* Charts */}
      {equity.length > 0 && (
        <Box sx={{ mt: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <BacktestEquityChart points={equity} />
          <BacktestDrawdownChart points={equity} />
          <BacktestMonthlyReturnTable points={equity} />
        </Box>
      )}

      {loadingEquity && (
        <Box sx={{ mt: 3 }}>
          <Skeleton height={300} variant="rounded" />
        </Box>
      )}

      {/* Detail tabs */}
      {detail.status === 'COMPLETED' && (
        <Box sx={{ mt: 4 }}>
          <Card>
            <Tabs
              value={tab}
              onChange={(_, v) => {
                setTabError('');
                setTab(v as TabValue);
              }}
              sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}
            >
              {TABS.map((t) => (
                <Tab key={t.value} value={t.value} label={t.label} />
              ))}
            </Tabs>

            {tabError && (
              <Alert
                severity="error"
                action={
                  <Button color="inherit" onClick={() => setRetryVersion((v) => v + 1)}>
                    重试
                  </Button>
                }
              >
                {tabError}
              </Alert>
            )}
            {/* Trades */}
            {tab === 'trades' && !tabError && (
              <BacktestTradesTable
                items={trades}
                total={tradesTotal}
                page={tradesPage}
                pageSize={tradesPageSize}
                loading={loadingTrades}
                onPageChange={(p) => setTradesPage(p)}
                onPageSizeChange={(s) => {
                  setTradesPageSize(s);
                  setTradesPage(0);
                }}
              />
            )}

            {/* Positions */}
            {tab === 'positions' && (
              <Box>
                <Box sx={{ px: 2, pt: 2, pb: 1, display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    快照日期：
                  </Typography>
                  <DatePicker
                    value={positionDate ? dayjs(positionDate) : null}
                    onChange={(v) => {
                      if (v && !v.isValid()) return;
                      setRequestedDate(v?.format('YYYY-MM-DD') ?? '');
                    }}
                  />
                </Box>
                {loadingPositions && <Skeleton height={120} variant="rounded" />}
                {!tabError && !loadingPositions && (
                  <BacktestPositionsTable items={positions} loading={false} />
                )}
              </Box>
            )}

            {/* Rebalance logs */}
            {tab === 'logs' && !tabError && (
              <BacktestRebalanceLogTable items={rebalanceLogs} loading={loadingLogs} />
            )}

            {/* Config */}
            {tab === 'config' && (
              <CardContent sx={{ p: 3 }}>
                <BacktestConfigDrawer detail={detail} />
              </CardContent>
            )}

            {/* Advanced Analysis */}
            {tab === 'advanced' && runId && (
              <BacktestAdvancedAnalysisTab runId={runId} strategyType={detail.strategyType} />
            )}
          </Card>
        </Box>
      )}

      <ReportGenerateDialog
        open={reportDialogOpen}
        onClose={() => setReportDialogOpen(false)}
        onGenerated={() => setReportDialogOpen(false)}
        defaultType="BACKTEST"
        defaultParams={{ runId: runId ?? '' }}
      />

      <BacktestApplyPortfolioDialog
        open={applyDialogOpen}
        initialCapital={detail.initialCapital}
        onClose={() => setApplyDialogOpen(false)}
        runId={runId ?? ''}
        onSuccess={(_, name) => setApplySnackbar(`已成功导入组合「${name}」`)}
      />

      <Snackbar
        open={Boolean(applySnackbar)}
        autoHideDuration={4000}
        onClose={() => setApplySnackbar('')}
        message={applySnackbar}
      />
    </DashboardContent>
  );
}
