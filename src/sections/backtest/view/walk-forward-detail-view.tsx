import type { IconifyProps } from 'src/components/iconify';
import type { WalkForwardWindow, WalkForwardRunDetail } from 'src/api/backtest';

import { useParams, useSearchParams } from 'react-router-dom';
import { useRef, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { RouterLink } from 'src/routes/components';

import { useListRequest } from 'src/hooks/use-list-request';

import { fmtTradeDate } from 'src/utils/format-time';

import { DashboardContent } from 'src/layouts/dashboard';
import {
  cancelWalkForwardRun,
  getWalkForwardEquity,
  getWalkForwardRunDetail,
} from 'src/api/backtest';

import { Label } from 'src/components/label';
import { Iconify } from 'src/components/iconify';

import { useBacktestJob } from '../hooks/use-backtest-job';
import { WalkForwardConfigRecap } from '../walk-forward-config-recap';
import { WalkForwardEquityChart } from '../walk-forward-equity-chart';
import { WalkForwardWindowTable } from '../walk-forward-window-table';
import { WalkForwardWindowDrawer } from '../walk-forward-window-drawer';
import { WalkForwardProgressCard } from '../walk-forward-progress-card';
import { WalkForwardSummaryCards } from '../walk-forward-summary-cards';
import { WalkForwardRobustnessPanel } from '../walk-forward-robustness-panel';
import { robustnessColor, robustnessLabel, computeRobustnessStats } from '../walk-forward-utils';
import {
  STATUS_COLOR,
  STATUS_LABEL,
  STRATEGY_TYPE_LABEL,
  WF_OPTIMIZE_METRIC_OPTIONS,
} from '../constants';

import type { BacktestProgressEvent } from '../hooks/use-backtest-job';

// ----------------------------------------------------------------------

type DetailTab = 'overview' | 'robustness' | 'windows' | 'config';

const DETAIL_TABS: Array<{ value: DetailTab; label: string; icon: IconifyProps['icon'] }> = [
  { value: 'overview', label: '总览', icon: 'solar:chart-2-bold' },
  { value: 'robustness', label: '稳健性', icon: 'solar:shield-check-bold' },
  { value: 'windows', label: '窗口明细', icon: 'solar:list-bold' },
  { value: 'config', label: '配置复盘', icon: 'solar:settings-bold-duotone' },
];

function resolveTab(value: string | null): DetailTab {
  return DETAIL_TABS.some((tab) => tab.value === value) ? (value as DetailTab) : 'overview';
}

export function WalkForwardDetailView() {
  const { wfRunId } = useParams<{ wfRunId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [detail, setDetail] = useState<WalkForwardRunDetail | null>(null);
  const [equityVersion, refreshEquity] = useState(0);
  const loadEquity = useCallback(
    (signal: AbortSignal) => getWalkForwardEquity(wfRunId ?? '', signal),
    [wfRunId]
  );
  const equity = useListRequest(loadEquity, {
    errorMessage: '净值曲线加载失败',
    enabled: !!wfRunId && detail?.wfRunId === wfRunId && detail.status === 'COMPLETED',
    refreshKey: equityVersion,
  });
  const [progressEvent, setProgressEvent] = useState<BacktestProgressEvent | null>(null);
  const [selectedWindow, setSelectedWindow] = useState<WalkForwardWindow | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [error, setError] = useState('');

  const requestVersion = useRef(0);
  const pending = useRef(false);
  const loadDetail = useCallback(
    async (background = false) => {
      if (background && pending.current) return;
      const version = ++requestVersion.current;
      if (!wfRunId) {
        setLoadingDetail(false);
        return;
      }
      pending.current = true;
      if (!background) setLoadingDetail(true);
      setError('');
      try {
        const d = await getWalkForwardRunDetail(wfRunId);
        if (requestVersion.current !== version) return;
        if (!d) throw new Error('任务不存在');
        setDetail(d);

        if (d.status === 'COMPLETED') refreshEquity((versionKey) => versionKey + 1);
      } catch (err) {
        if (requestVersion.current === version)
          setError(err instanceof Error ? err.message : '获取详情失败');
      } finally {
        if (requestVersion.current === version) {
          pending.current = false;
          setLoadingDetail(false);
        }
      }
    },
    [wfRunId]
  );

  useEffect(() => {
    setDetail(null);
    setProgressEvent(null);
    setSelectedWindow(null);
    void loadDetail();
    return () => {
      requestVersion.current += 1;
      pending.current = false;
    };
  }, [loadDetail]);

  useEffect(() => {
    if (
      detail?.status !== 'RUNNING' &&
      detail?.status !== 'QUEUED' &&
      detail?.status !== 'CANCEL_REQUESTED'
    )
      return undefined;
    const timer = window.setInterval(() => {
      void loadDetail(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [detail?.status, loadDetail]);

  useBacktestJob(detail?.jobId, {
    onReconnect: () => {
      void loadDetail(true);
    },
    onProgress: (evt) => {
      setProgressEvent(evt);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              progress: evt.progress,
              completedWindows: evt.completedWindows ?? prev.completedWindows,
              windowCount: evt.windowCount ?? prev.windowCount,
            }
          : prev
      );
    },
    onCompleted: () => {
      void loadDetail();
    },
    onFailed: (evt) => {
      setDetail((prev) => (prev ? { ...prev, status: 'FAILED', failedReason: evt.reason } : prev));
    },
  });

  const handleCancel = useCallback(async () => {
    if (!wfRunId) return;
    setError('');
    try {
      await cancelWalkForwardRun(wfRunId);
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : '取消失败，请重试');
    }
  }, [loadDetail, wfRunId]);

  if (loadingDetail) {
    return (
      <DashboardContent>
        <Skeleton variant="text" width={300} height={40} sx={{ mb: 3 }} />
        <Skeleton variant="rounded" height={120} sx={{ mb: 2 }} />
        <Skeleton variant="rounded" height={280} />
      </DashboardContent>
    );
  }

  if (!detail) {
    return (
      <DashboardContent>
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => void loadDetail()}>
              重试
            </Button>
          }
        >
          {error || '任务不存在'}
        </Alert>
      </DashboardContent>
    );
  }

  const optimizeLabel =
    WF_OPTIMIZE_METRIC_OPTIONS.find((o) => o.value === detail.optimizeMetric)?.label ??
    detail.optimizeMetric;
  const activeTab = resolveTab(searchParams.get('tab'));
  const robustnessStats = computeRobustnessStats(detail);
  const isActiveRun = detail.status === 'RUNNING' || detail.status === 'QUEUED';

  const handleTabChange = (_: unknown, next: DetailTab) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <DashboardContent>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'flex-start', gap: 2 }}>
        <Button
          component={RouterLink}
          href="/backtest/walk-forward"
          startIcon={<Iconify icon="solar:arrow-left-bold" width={18} />}
          variant="text"
          size="small"
          sx={{ mt: 0.5 }}
        >
          列表
        </Button>
        <Box sx={{ flex: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            <Typography component="h1" variant="h5">
              {detail.name || '未命名 WF 任务'}
            </Typography>
            <Label color={STATUS_COLOR[detail.status] ?? 'default'}>
              {STATUS_LABEL[detail.status] ?? detail.status}
            </Label>
            <Label color={robustnessColor(robustnessStats.level)}>
              {robustnessLabel(robustnessStats.level)}
            </Label>
          </Box>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
            {STRATEGY_TYPE_LABEL[detail.baseStrategyType] ?? detail.baseStrategyType} ·{' '}
            {fmtTradeDate(detail.fullStartDate)} ~ {fmtTradeDate(detail.fullEndDate)} · IS{' '}
            {detail.inSampleDays}天 / OOS {detail.outOfSampleDays}天 · 优化: {optimizeLabel}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ mt: 0.5, flexShrink: 0 }}>
          {isActiveRun && (
            <Button
              color="warning"
              variant="outlined"
              size="small"
              startIcon={<Iconify icon="solar:stop-circle-bold" width={16} />}
              onClick={() => {
                void handleCancel();
              }}
            >
              取消
            </Button>
          )}
          <Button
            variant="outlined"
            size="small"
            startIcon={<Iconify icon="solar:refresh-bold" width={16} />}
            onClick={() => {
              void loadDetail();
            }}
          >
            刷新
          </Button>
        </Stack>
      </Box>

      {error && (
        <Alert severity="warning" sx={{ mb: 3 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Progress for running */}
      {isActiveRun && (
        <Box sx={{ mb: 3 }}>
          <WalkForwardProgressCard detail={detail} progressEvent={progressEvent} />
        </Box>
      )}

      {detail.status === 'FAILED' && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {detail.failedReason || '任务执行失败'}
        </Alert>
      )}

      <Card sx={{ mb: 3 }}>
        <Tabs
          value={activeTab}
          variant="scrollable"
          scrollButtons="auto"
          aria-label="walk forward detail tabs"
          onChange={handleTabChange}
          sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          {DETAIL_TABS.map((tab) => (
            <Tab
              key={tab.value}
              value={tab.value}
              label={tab.label}
              icon={<Iconify icon={tab.icon} width={18} />}
              iconPosition="start"
            />
          ))}
        </Tabs>
      </Card>

      {activeTab === 'overview' && (
        <Stack spacing={3}>
          <WalkForwardSummaryCards detail={detail} />
          <Card>
            <CardContent>
              <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
                OOS 净值曲线
              </Typography>
              {equity.error && (
                <Alert
                  severity="error"
                  action={
                    <Button color="inherit" onClick={equity.reload}>
                      重试净值
                    </Button>
                  }
                >
                  {equity.error}
                  {equity.data && '。保留上次成功加载的结果。'}
                </Alert>
              )}
              {equity.loading && !equity.data && <Skeleton variant="rounded" height={280} />}
              {equity.data && <WalkForwardEquityChart points={equity.data.points} />}
            </CardContent>
          </Card>
        </Stack>
      )}

      {activeTab === 'robustness' && <WalkForwardRobustnessPanel detail={detail} />}

      {activeTab === 'windows' && (
        <Card>
          <CardContent>
            <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
              窗口汇总 ({detail.windows.length} 个)
            </Typography>
            <Alert severity="info" sx={{ mb: 2 }}>
              点击窗口可查看已返回的汇总指标；窗口级净值、成交、持仓与调仓钻取尚未开放。
            </Alert>
            <WalkForwardWindowTable windows={detail.windows} onWindowClick={setSelectedWindow} />
          </CardContent>
        </Card>
      )}

      {activeTab === 'config' && <WalkForwardConfigRecap detail={detail} />}

      {wfRunId && (
        <WalkForwardWindowDrawer
          open={Boolean(selectedWindow)}
          windowItem={selectedWindow}
          onClose={() => setSelectedWindow(null)}
        />
      )}
    </DashboardContent>
  );
}
