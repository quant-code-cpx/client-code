import type { ManualCrossCheck, DataQualityCheckItem } from 'src/api/tushare-sync';

import Box from '@mui/material/Box';
import Table from '@mui/material/Table';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Skeleton from '@mui/material/Skeleton';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import ToggleButton from '@mui/material/ToggleButton';
import TableContainer from '@mui/material/TableContainer';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { fDateTime } from 'src/utils/format-time';

import { Label } from 'src/components/label';
import { Iconify } from 'src/components/iconify';
import { Scrollbar } from 'src/components/scrollbar';

// ----------------------------------------------------------------------

export const CROSS_CHECK_LABEL: Record<string, string> = {
  'C-01': 'C-01 日线↔每日指标',
  'C-02': 'C-02 日线↔复权因子',
  'C-03': 'C-03 日线↔涨跌停',
  'C-04': 'C-04 日线↔停牌互斥',
  'C-05': 'C-05 利润表↔资产负债表',
  'C-06': 'C-06 利润表↔现金流量表',
  'C-07': 'C-07 指数权重→基础信息',
  'C-08': 'C-08 指数行情↔指数权重',
};

const STATUS_COLOR: Record<string, 'success' | 'warning' | 'error'> = {
  pass: 'success',
  warn: 'warning',
  fail: 'error',
};

const STATUS_LABEL: Record<string, string> = {
  pass: '通过',
  warn: '警告',
  fail: '失败',
};

export type ManualCheckResult = {
  mode: 'recent' | 'full';
  receivedAt: Date;
  rows: ManualCrossCheck[];
};

type Props = {
  manualResult?: ManualCheckResult | null;
  historyError?: string;
  onRetryHistory?: () => void;
  rows: DataQualityCheckItem[];
  loading: boolean;
  triggering: boolean;
  mode: 'recent' | 'full';
  disabled?: boolean;
  disabledReason?: string;
  onModeChange: (mode: 'recent' | 'full') => void;
  onRunCheck: () => void;
};

export function CrossTableCheckPanel({
  rows,
  manualResult,
  historyError,
  onRetryHistory,
  loading,
  triggering,
  mode,
  disabled = false,
  disabledReason = '',
  onModeChange,
  onRunCheck,
}: Props) {
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
          跨表一致性对账（近期 6 项，全量 8 项）
        </Typography>
        <ToggleButtonGroup
          value={mode}
          exclusive
          disabled={disabled || triggering}
          onChange={(_, v) => v && onModeChange(v)}
          size="small"
        >
          <ToggleButton value="recent">近期（默认）</ToggleButton>
          <ToggleButton value="full">全量（耗时较长）</ToggleButton>
        </ToggleButtonGroup>
        <Tooltip title={disabled ? disabledReason : ''}>
          <span>
            <Button
              loading={triggering}
              variant="outlined"
              color="info"
              size="small"
              disabled={disabled}
              startIcon={<Iconify icon="solar:restart-bold" />}
              onClick={onRunCheck}
            >
              立即执行对账
            </Button>
          </span>
        </Tooltip>
      </Box>

      {manualResult && (
        <Box sx={{ mb: 2 }}>
          <Typography variant="subtitle2">
            即时结果 · {manualResult.mode === 'recent' ? '近期' : '全量'} ·{' '}
            {manualResult.rows.length} 项
          </Typography>
          <Typography variant="caption" color="text.secondary">
            收到结果时间 {fDateTime(manualResult.receivedAt)}，本次结果不写入历史记录。
          </Typography>
          <CheckTable rows={manualResult.rows} history={false} />
        </Box>
      )}

      <Typography variant="subtitle2">历史对账记录</Typography>
      {historyError ? (
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={onRetryHistory}>
              重试
            </Button>
          }
        >
          {historyError}
        </Alert>
      ) : (
        <CheckTable rows={rows} loading={loading} history />
      )}

      <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
        每日同步后自动执行近期对账。全量对账范围更广，建议在业务低谷期手动执行。
      </Alert>
    </Box>
  );
}

function CheckTable({
  rows,
  history,
  loading = false,
}: {
  rows: Array<ManualCrossCheck | DataQualityCheckItem>;
  history: boolean;
  loading?: boolean;
}) {
  const columns = history ? 4 : 3;
  return (
    <Scrollbar>
      <TableContainer sx={{ overflow: 'unset' }}>
        <Table sx={{ minWidth: 600 }} aria-label={history ? '历史对账记录' : '即时对账结果'}>
          <TableHead>
            <TableRow>
              <TableCell>对账项</TableCell>
              <TableCell>状态</TableCell>
              <TableCell>消息</TableCell>
              {history && <TableCell>检查时间</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={columns}>
                  <Skeleton />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns} align="center">
                  {history ? '所选期间暂无跨表对账记录' : '本次未返回对账结果'}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={'id' in row ? row.id : row.dataSet} hover>
                  <TableCell>{CROSS_CHECK_LABEL[row.dataSet] ?? row.dataSet}</TableCell>
                  <TableCell>
                    <Label color={STATUS_COLOR[row.status] ?? 'default'} variant="soft">
                      {STATUS_LABEL[row.status] ?? row.status}
                    </Label>
                  </TableCell>
                  <TableCell sx={{ color: 'text.secondary', maxWidth: 320 }}>
                    {row.message ?? '—'}
                  </TableCell>
                  {'checkDate' in row && <TableCell>{fDateTime(row.checkDate)}</TableCell>}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Scrollbar>
  );
}
