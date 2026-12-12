import type {
  AdminBackfillJob,
  AdminBackfillResult,
  PrecomputeStatusItem,
  AdminBackfillResponse,
} from 'src/api/factor';

import dayjs from 'dayjs';
import { useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Switch from '@mui/material/Switch';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import Autocomplete from '@mui/material/Autocomplete';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import FormControlLabel from '@mui/material/FormControlLabel';

import { adminBackfill, getBackfillJob } from 'src/api/factor';

import { Iconify } from 'src/components/iconify';
import { DatePicker } from 'src/components/date-picker';

// ─── Helpers ──────────────────────────────────────────────────

function formatToTradeDate(date: string): string {
  // Strip hyphens: '2024-01-15' → '20240115'
  return date.replace(/-/g, '');
}

function tradeDateToInput(tradeDate: string): string {
  // '20240115' → '2024-01-15'
  if (tradeDate.length !== 8) return tradeDate;
  return `${tradeDate.slice(0, 4)}-${tradeDate.slice(4, 6)}-${tradeDate.slice(6, 8)}`;
}

function diffDays(start: string, end: string): number {
  const a = new Date(start);
  const b = new Date(end);
  return Math.abs((b.getTime() - a.getTime()) / 86400000);
}

export function formatBackfillSuccess(response: AdminBackfillResult): string {
  return `回补完成：处理 ${response.datesProcessed} 个交易日，跳过 ${response.datesSkipped} 个，写入 ${response.totalRows.toLocaleString()} 行`;
}

// ─── Types ────────────────────────────────────────────────────

type Props = {
  /** Factor items from the status tab — used to build autocomplete options. */
  statusItems: PrecomputeStatusItem[];
  /** Pre-selected factor names injected from the status tab via "回补" bulk action. */
  injectedFactorNames?: string[];
  receipt?: AdminBackfillResponse | null;
  onSubmitted?: (response: AdminBackfillResponse) => void;
};

export function FactorAdminBackfillForm({
  statusItems,
  injectedFactorNames = [],
  onSubmitted,
  receipt,
}: Props) {
  const [selectedFactors, setSelectedFactors] = useState<string[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [skipExisting, setSkipExisting] = useState(true);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<AdminBackfillResponse | null>(null);
  const current = receipt ?? submitted;
  const [job, setJob] = useState<AdminBackfillJob | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [queryError, setQueryError] = useState('');
  const busy =
    !!current &&
    (!job ||
      job.jobId !== current.jobId ||
      ['QUEUED', 'RUNNING', 'CANCEL_REQUESTED'].includes(job.status));
  useEffect(() => {
    if (!current) return undefined;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const update = async () => {
      try {
        const state = await getBackfillJob(current.jobId);
        if (!active) return;
        setJob(state);
        if (['QUEUED', 'RUNNING', 'CANCEL_REQUESTED'].includes(state.status))
          timer = setTimeout(update, 3000);
      } catch (err) {
        if (active) setQueryError(err instanceof Error ? err.message : '任务进度查询失败');
      }
    };
    setQueryError('');
    void update();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [current, refresh]);

  // Inject from parent (bulk action)
  useEffect(() => {
    if (injectedFactorNames.length > 0) {
      setSelectedFactors(injectedFactorNames);
    }
  }, [injectedFactorNames]);

  const factorOptions = statusItems.map((it) => it.factorName);

  const dateSpan = startDate && endDate ? diffDays(startDate, endDate) : 0;
  const isLong = dateSpan > 365;

  const validateForm = (): string => {
    if (selectedFactors.length === 0) return '请至少选择一个因子';
    if (selectedFactors.length > 100) return '单次最多选择 100 个因子';
    if (!startDate) return '请选择起始日期';
    if (!endDate) return '请选择结束日期';
    if (startDate > endDate) return '起始日期不能晚于结束日期';
    return '';
  };

  const handleSubmitClick = () => {
    const err = validateForm();
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    setConfirmOpen(false);
    setLoading(true);
    setError('');

    try {
      const res = await adminBackfill({
        factorNames: selectedFactors,
        startDate: formatToTradeDate(startDate),
        endDate: formatToTradeDate(endDate),
        skipExisting,
      });
      setJob(null);
      setSubmitted(res);
      onSubmitted?.(res);
    } catch {
      setError('提交失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 680 }}>
      <Stack spacing={3}>
        {/* Factor selector */}
        <Autocomplete
          multiple
          options={factorOptions}
          value={selectedFactors}
          onChange={(_, val) => setSelectedFactors(val)}
          disableCloseOnSelect
          renderOption={(props, option, { selected }) => (
            <li {...props}>
              <Checkbox size="small" style={{ marginRight: 8 }} checked={selected} />
              {option}
            </li>
          )}
          renderInput={(params) => (
            <TextField {...params} label="选择因子" placeholder="搜索因子标识…" size="small" />
          )}
        />

        {/* Date range */}
        <Stack direction="row" spacing={2} alignItems="center">
          <DatePicker
            label="起始日期"
            value={startDate ? dayjs(startDate) : null}
            onChange={(value) => setStartDate(value?.format('YYYY-MM-DD') ?? '')}
            sx={{ flex: 1 }}
          />
          <Typography variant="body2" color="text.secondary">
            —
          </Typography>
          <DatePicker
            label="结束日期"
            value={endDate ? dayjs(endDate) : null}
            onChange={(value) => setEndDate(value?.format('YYYY-MM-DD') ?? '')}
            sx={{ flex: 1 }}
          />
        </Stack>

        {isLong && (
          <Alert severity="warning" icon={<Iconify icon="solar:danger-triangle-bold" />}>
            回补区间超过 365 天（约 {Math.round(dateSpan)} 天），可能耗时较长，请确认。
          </Alert>
        )}

        {/* Options */}
        <Tooltip title="若某因子在该交易日已有数据，跳过计算（节省时间）">
          <FormControlLabel
            control={
              <Switch checked={skipExisting} onChange={(e) => setSkipExisting(e.target.checked)} />
            }
            label="跳过已有数据"
          />
        </Tooltip>

        {/* Messages */}
        {error && <Alert severity="error">{error}</Alert>}
        {current && (
          <Alert severity="info">
            {current.deduplicated ? '复用已有回补任务' : '已提交回补任务'} · {current.jobId}
            {busy &&
              job &&
              job.jobId === current.jobId &&
              ` · ${job.status === 'CANCEL_REQUESTED' ? '取消中' : job.status === 'QUEUED' ? '排队中' : '执行中'} ${job.progress}%`}
          </Alert>
        )}
        {queryError && (
          <Alert
            severity="warning"
            action={
              <Button color="inherit" onClick={() => setRefresh((r) => r + 1)}>
                重试
              </Button>
            }
          >
            进度查询失败 · {queryError}
          </Alert>
        )}
        {job?.status === 'COMPLETED' && (
          <Alert severity="success">
            {job.result && Number.isFinite(job.result.totalRows)
              ? formatBackfillSuccess(job.result)
              : '回补已完成，暂无统计数据'}
          </Alert>
        )}
        {job?.status === 'FAILED' && (
          <Alert severity="error">回补执行失败 · {job.failedReason || '未提供失败原因'}</Alert>
        )}
        {job?.status === 'CANCELLED' && <Alert severity="info">回补任务已取消</Alert>}

        {/* Submit */}
        <Box>
          <Button
            variant="contained"
            disabled={loading || busy}
            onClick={handleSubmitClick}
            startIcon={<Iconify icon="solar:history-bold" />}
          >
            {loading ? '执行中…' : '执行历史回补'}
          </Button>
        </Box>
      </Stack>

      {/* Confirm dialog for long spans */}
      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>确认提交回补</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            将对 <strong>{selectedFactors.length}</strong> 个因子回补{' '}
            <strong>
              {tradeDateToInput(formatToTradeDate(startDate))} ~{' '}
              {tradeDateToInput(formatToTradeDate(endDate))}
            </strong>
            {isLong ? (
              <>
                （
                <Typography
                  component="span"
                  sx={(theme) => ({
                    color: 'warning.dark',
                    ...theme.applyStyles('dark', { color: 'warning.light' }),
                  })}
                >
                  共 {Math.round(dateSpan)} 天
                </Typography>
                ）
              </>
            ) : null}
            ，确认提交？
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="text" color="inherit" onClick={() => setConfirmOpen(false)}>
            取消
          </Button>
          <Button variant="contained" onClick={handleConfirm}>
            确认
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
