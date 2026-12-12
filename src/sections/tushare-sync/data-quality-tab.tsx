import type { SyntheticEvent } from 'react';
import type {
  QualityJob,
  RepairSummary,
  ValidationLogItem,
  RepairQueueStatus,
  QualityCheckSummary,
  QualityHealthStatus,
} from 'src/api/tushare-sync';

import { useRef, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import Snackbar from '@mui/material/Snackbar';
import Accordion from '@mui/material/Accordion';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import ToggleButton from '@mui/material/ToggleButton';
import AccordionSummary from '@mui/material/AccordionSummary';
import AccordionDetails from '@mui/material/AccordionDetails';
import CircularProgress from '@mui/material/CircularProgress';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { useListRequest } from 'src/hooks/use-list-request';

import { fDateTime } from 'src/utils/format-time';

import { tushareSyncApi } from 'src/api/tushare-sync';
import { useLastQualitySummary } from 'src/contexts/sync-notification-context';

import { Iconify } from 'src/components/iconify';

import { DataGapsPanel } from './data-gaps-panel';
import { AutoRepairPanel } from './auto-repair-panel';
import { ValidationLogTable } from './validation-log-table';
import { CrossTableCheckPanel } from './cross-table-check-panel';
import { QualityHealthAccordion } from './quality-health-accordion';
import { DataQualityReportTable } from './data-quality-report-table';

import type { ManualCheckResult } from './cross-table-check-panel';

const JOB_STATUS: Record<QualityJob['status'], string> = {
  PENDING: '排队中',
  RUNNING: '检查中',
  RETRY: '等待重试',
  COMPLETED: '已完成',
  DEAD: '检查失败',
};

type SubmittedCheck = {
  id: string;
  job?: QualityJob;
  loading?: boolean;
  error?: string;
};

type QualityPanel = 'health' | 'tools' | 'results';
type QualityErrorKey = 'health' | 'summary' | 'validation' | 'repair';

type Props = {
  isReadOnly?: boolean;
  refreshKey?: number;
  focusPanel?: QualityPanel;
  focusRequest?: number;
};

const READ_ONLY_TOOLTIP = '仅超级管理员可执行';
const QUALITY_PANEL_STORAGE_KEY = 'tushare-sync:quality-panel:v2';

function getInitialPanel(): QualityPanel {
  try {
    const saved = sessionStorage.getItem(QUALITY_PANEL_STORAGE_KEY);
    if (saved === 'tools' || saved === 'results') return saved;
  } catch {
    // ignore storage unavailable
  }
  return 'health';
}

function useQualityReport(refreshKey: number) {
  const [qualityDays, setQualityDays] = useState(7);
  const load = useCallback(
    (signal: AbortSignal) => tushareSyncApi.getQualityReport(qualityDays, signal),
    [qualityDays]
  );
  const {
    data,
    loading: reportLoading,
    error: reportError,
    reload: fetchQualityReport,
  } = useListRequest(load, { refreshKey, errorMessage: '获取质量报告失败' });
  return {
    qualityDays,
    setQualityDays,
    qualityReport: data ?? [],
    reportLoading,
    reportError,
    fetchQualityReport,
  };
}

export function DataQualityTab({
  isReadOnly = false,
  refreshKey = 0,
  focusPanel,
  focusRequest = 0,
}: Props) {
  const [jobs, setJobs] = useState<SubmittedCheck[]>([]);
  const [manualResult, setManualResult] = useState<ManualCheckResult | null>(null);
  const {
    qualityDays,
    setQualityDays,
    qualityReport,
    reportLoading,
    reportError,
    fetchQualityReport,
  } = useQualityReport(refreshKey);
  const [checkTriggering, setCheckTriggering] = useState(false);

  const [validationLogs, setValidationLogs] = useState<ValidationLogItem[]>([]);
  const [validationLoading, setValidationLoading] = useState(true);

  const [healthStatus, setHealthStatus] = useState<QualityHealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [qualitySummary, setQualitySummary] = useState<QualityCheckSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  const [crossCheckMode, setCrossCheckMode] = useState<'recent' | 'full'>('recent');
  const [crossCheckTriggering, setCrossCheckTriggering] = useState(false);

  const [repairSummary, setRepairSummary] = useState<RepairSummary | null>(null);
  const [repairLoading, setRepairLoading] = useState(false);
  const [repairStatus, setRepairStatus] = useState<RepairQueueStatus | null>(null);
  const [repairStatusLoading, setRepairStatusLoading] = useState(true);
  const [expandedPanel, setExpandedPanel] = useState<QualityPanel>(getInitialPanel);
  const [errors, setErrors] = useState<Partial<Record<QualityErrorKey, string>>>({});

  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'info' | 'warning' | 'error';
  }>({ open: false, message: '', severity: 'info' });
  const showSnackbar = (
    message: string,
    severity: 'success' | 'info' | 'warning' | 'error' = 'info'
  ) => setSnackbar({ open: true, message, severity });

  const lastQualitySummary = useLastQualitySummary();

  const setBlockError = useCallback((key: QualityErrorKey, message: string) => {
    setErrors((current) => ({ ...current, [key]: message }));
  }, []);

  const clearBlockError = useCallback((key: QualityErrorKey) => {
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }, []);

  const handlePanelChange = (panel: QualityPanel) => (_: SyntheticEvent, expanded: boolean) => {
    if (!expanded) return;
    setExpandedPanel(panel);
    try {
      sessionStorage.setItem(QUALITY_PANEL_STORAGE_KEY, panel);
    } catch {
      // ignore storage unavailable
    }
  };

  const fetchHealthStatus = useCallback(async () => {
    setHealthLoading(true);
    clearBlockError('health');
    try {
      const data = await tushareSyncApi.getQualityHealth();
      setHealthStatus(data);
    } catch (err) {
      setBlockError('health', err instanceof Error ? err.message : '获取质量健康状态失败');
    } finally {
      setHealthLoading(false);
    }
  }, [clearBlockError, setBlockError]);

  const fetchQualitySummary = useCallback(async () => {
    setSummaryLoading(true);
    clearBlockError('summary');
    try {
      const data = await tushareSyncApi.getQualitySummary();
      setQualitySummary(data);
    } catch (err) {
      setBlockError('summary', err instanceof Error ? err.message : '获取质量摘要失败');
    } finally {
      setSummaryLoading(false);
    }
  }, [clearBlockError, setBlockError]);

  const fetchValidationLogs = useCallback(async () => {
    setValidationLoading(true);
    clearBlockError('validation');
    try {
      const data = await tushareSyncApi.getValidationLogs(undefined, 100);
      setValidationLogs(data);
    } catch (err) {
      setBlockError('validation', err instanceof Error ? err.message : '获取校验异常失败');
    } finally {
      setValidationLoading(false);
    }
  }, [clearBlockError, setBlockError]);

  const fetchRepairStatus = useCallback(async () => {
    setRepairStatusLoading(true);
    clearBlockError('repair');
    try {
      const data = await tushareSyncApi.getRepairQueueStatus();
      setRepairStatus(data);
    } catch (err) {
      setBlockError('repair', err instanceof Error ? err.message : '获取补数队列状态失败');
    } finally {
      setRepairStatusLoading(false);
    }
  }, [clearBlockError, setBlockError]);

  useEffect(() => {
    fetchHealthStatus();
    fetchQualitySummary();
    fetchValidationLogs();
    fetchRepairStatus();
  }, [fetchHealthStatus, fetchQualitySummary, fetchRepairStatus, fetchValidationLogs, refreshKey]);

  useEffect(() => {
    if (!focusPanel || focusRequest === 0) return;
    setExpandedPanel(focusPanel);
    try {
      sessionStorage.setItem(QUALITY_PANEL_STORAGE_KEY, focusPanel);
    } catch {
      // ignore storage unavailable
    }
  }, [focusPanel, focusRequest]);

  const previousSummary = useRef(lastQualitySummary);
  useEffect(() => {
    if (!lastQualitySummary || previousSummary.current === lastQualitySummary) return;
    previousSummary.current = lastQualitySummary;
    setQualitySummary(lastQualitySummary);
    void fetchHealthStatus();
    fetchQualityReport();
    void fetchRepairStatus();
  }, [lastQualitySummary, fetchHealthStatus, fetchQualityReport, fetchRepairStatus]);

  const handleTriggerCheck = async () => {
    if (isReadOnly) return;
    setCheckTriggering(true);
    try {
      const res = await tushareSyncApi.triggerQualityCheck();
      setJobs((current) => [{ id: res.jobId }, ...current.filter((item) => item.id !== res.jobId)]);
      showSnackbar('质量检查已提交，可查询任务状态。', 'info');
    } catch (err) {
      showSnackbar(err instanceof Error ? err.message : '提交失败，请重试', 'error');
    } finally {
      setCheckTriggering(false);
    }
  };

  const checkJobStatus = async (id: string) => {
    const update = (changes: Partial<SubmittedCheck>) =>
      setJobs((current) =>
        current.map((item) => (item.id === id ? { ...item, ...changes } : item))
      );
    update({ loading: true, error: '' });
    try {
      const job = await tushareSyncApi.getQualityJob(id);
      update({ job, loading: false });
      if (job.status === 'COMPLETED') {
        void fetchHealthStatus();
        void fetchQualitySummary();
      }
    } catch (error) {
      update({
        loading: false,
        error: error instanceof Error ? error.message : '任务状态查询失败',
      });
    }
  };

  const handleRunCrossCheck = async () => {
    if (isReadOnly) return;
    setCrossCheckTriggering(true);
    try {
      const result = await tushareSyncApi.runCrossTableCheck(crossCheckMode);
      setManualResult({ mode: crossCheckMode, rows: result, receivedAt: new Date() });
      showSnackbar(`本次对账返回 ${result.length} 项结果`, 'info');
    } catch {
      showSnackbar('跨表对账执行失败', 'error');
    } finally {
      setCrossCheckTriggering(false);
    }
  };

  const handleTriggerRepair = async () => {
    if (isReadOnly) return;
    if (
      !window.confirm(
        '将根据最近一轮质量检查结果，对 fail 状态的数据集自动生成补数任务并入队，是否继续？'
      )
    )
      return;

    setRepairLoading(true);
    try {
      const result = await tushareSyncApi.triggerAutoRepair();
      setRepairSummary(result);
      await fetchRepairStatus();
      showSnackbar(`补数任务已入队 ${result.executed} 个`, 'info');
    } catch {
      showSnackbar('触发补数失败', 'error');
    } finally {
      setRepairLoading(false);
    }
  };

  const crossTableRows = qualityReport.filter((r) => r.checkType === 'cross-table');
  const nonCrossRows = qualityReport.filter((r) => r.checkType !== 'cross-table');

  return (
    <Box sx={{ mt: 3 }}>
      <QualityHealthAccordion
        expanded={expandedPanel === 'health'}
        health={healthStatus}
        summary={qualitySummary}
        healthLoading={healthLoading}
        summaryLoading={summaryLoading}
        healthError={errors.health ?? ''}
        summaryError={errors.summary ?? ''}
        onChange={handlePanelChange('health')}
        onRetryHealth={fetchHealthStatus}
        onRetrySummary={fetchQualitySummary}
      />

      <Accordion
        expanded={expandedPanel === 'tools'}
        onChange={handlePanelChange('tools')}
        slotProps={{ transition: { unmountOnExit: true } }}
      >
        <AccordionSummary
          expandIcon={<Iconify icon="solar:alt-arrow-down-bold" />}
          aria-controls="quality-tools-content"
          id="quality-tools-header"
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            主动检查工具
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          {isReadOnly && (
            <Alert severity="info" sx={{ mb: 2 }}>
              当前为只读模式，可查看检查工具配置；执行检查和补数需超级管理员权限。
            </Alert>
          )}

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3, flexWrap: 'wrap' }}>
            <Tooltip title={isReadOnly ? READ_ONLY_TOOLTIP : ''}>
              <span>
                <Button
                  loading={checkTriggering}
                  variant="outlined"
                  size="small"
                  disabled={isReadOnly}
                  startIcon={<Iconify icon="solar:shield-check-bold" />}
                  onClick={handleTriggerCheck}
                >
                  触发质量检查
                </Button>
              </span>
            </Tooltip>

            <ToggleButtonGroup
              value={qualityDays}
              exclusive
              onChange={(_, v) => v && setQualityDays(v)}
              size="small"
            >
              <ToggleButton value={7}>7天</ToggleButton>
              <ToggleButton value={14}>14天</ToggleButton>
              <ToggleButton value={30}>30天</ToggleButton>
            </ToggleButtonGroup>

            <Divider orientation="vertical" flexItem />

            <Tooltip title="刷新补数队列状态">
              <IconButton onClick={fetchRepairStatus} size="small" aria-label="刷新补数队列状态">
                {repairStatusLoading ? (
                  <CircularProgress size={16} />
                ) : (
                  <Iconify icon="solar:refresh-bold" />
                )}
              </IconButton>
            </Tooltip>
          </Box>

          {jobs.map(({ id, job, loading, error }) => (
            <Alert
              key={id}
              sx={{ mb: 2 }}
              severity={
                error || job?.status === 'DEAD'
                  ? 'error'
                  : job?.status === 'COMPLETED'
                    ? 'success'
                    : 'info'
              }
              action={
                <Button size="small" loading={loading} onClick={() => checkJobStatus(id)}>
                  查询任务状态
                </Button>
              }
            >
              质量检查 {id} · {job ? JOB_STATUS[job.status] : '已提交'}
              {job?.completedAt && ` · ${fDateTime(job.completedAt)}`}
              {error && ` · ${error}，请重试`}
              {job?.status === 'DEAD' && job.lastError && ` · ${job.lastError}`}
            </Alert>
          ))}

          <Card sx={{ mb: 3, px: 3, py: 2 }}>
            <CrossTableCheckPanel
              manualResult={manualResult}
              historyError={reportError}
              onRetryHistory={fetchQualityReport}
              rows={crossTableRows}
              loading={reportLoading}
              triggering={crossCheckTriggering}
              mode={crossCheckMode}
              disabled={isReadOnly}
              disabledReason={READ_ONLY_TOOLTIP}
              onModeChange={setCrossCheckMode}
              onRunCheck={handleRunCrossCheck}
            />
          </Card>

          <Card sx={{ mb: 3, px: 3, py: 2 }}>
            {errors.repair && (
              <Alert
                severity="error"
                sx={{ mb: 2 }}
                action={
                  <Button color="inherit" size="small" onClick={fetchRepairStatus}>
                    重试
                  </Button>
                }
              >
                {errors.repair}
                {repairStatus ? '，当前展示上次成功快照。' : ''}
              </Alert>
            )}
            <AutoRepairPanel
              summary={repairSummary}
              queueStatus={repairStatus}
              queueLoading={repairStatusLoading}
              repairing={repairLoading}
              disabled={isReadOnly}
              disabledReason={READ_ONLY_TOOLTIP}
              onTriggerRepair={handleTriggerRepair}
            />
          </Card>

          <Card>
            <Box sx={{ px: 3, py: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                数据缺口查询
              </Typography>
              <DataGapsPanel />
            </Box>
          </Card>
        </AccordionDetails>
      </Accordion>

      <Accordion
        expanded={expandedPanel === 'results'}
        onChange={handlePanelChange('results')}
        slotProps={{ transition: { unmountOnExit: true } }}
      >
        <AccordionSummary
          expandIcon={<Iconify icon="solar:alt-arrow-down-bold" />}
          aria-controls="quality-results-content"
          id="quality-results-header"
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            检查结果与异常
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Card sx={{ mb: 3 }}>
            <Box sx={{ px: 3, py: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                质量检查报告
              </Typography>
            </Box>
            {reportError && (
              <Alert
                severity="error"
                sx={{ mx: 3, mb: 2 }}
                action={
                  <Button color="inherit" size="small" onClick={fetchQualityReport}>
                    重试
                  </Button>
                }
              >
                {reportError}
                {qualityReport.length > 0 ? '，当前展示上次成功快照。' : ''}
              </Alert>
            )}
            <DataQualityReportTable
              rows={nonCrossRows}
              loading={reportLoading}
              days={qualityDays}
              showEmptyState={!reportError}
            />
          </Card>

          <Card>
            <Box sx={{ px: 3, py: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                校验异常日志（最近 100 条）
              </Typography>
            </Box>
            <Divider />
            {errors.validation && (
              <Alert
                severity="error"
                sx={{ m: 2 }}
                action={
                  <Button color="inherit" size="small" onClick={fetchValidationLogs}>
                    重试
                  </Button>
                }
              >
                {errors.validation}
                {validationLogs.length > 0 ? '，当前展示上次成功快照。' : ''}
              </Alert>
            )}
            <ValidationLogTable
              rows={validationLogs}
              loading={validationLoading}
              showEmptyState={!errors.validation}
            />
          </Card>
        </AccordionDetails>
      </Accordion>

      {/* Toast */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={snackbar.severity}
          onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
          variant="filled"
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
