import type {
  FactorCondition,
  SaveAsStrategyRequest,
  FactorAttributionResponse,
  FactorBacktestSubmitResponse,
} from 'src/api/factor';

import dayjs from 'dayjs';
import { Link } from 'react-router';
import { useState, useEffect } from 'react';

import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import Typography from '@mui/material/Typography';

import { fmtTradeDate } from 'src/utils/format-time';

import { getRunDetail } from 'src/api/backtest';
import { getFactorAttribution, submitFactorBacktest, saveFactorAsStrategy } from 'src/api/factor';

import { DatePicker } from 'src/components/date-picker';

export const BACKTEST_POOLS: Record<string, string> = {
  '': '全市场',
  '000300.SH': '沪深300',
  '000905.SH': '中证500',
  '000852.SH': '中证1000',
  '000016.SH': '上证50',
};
const FREQUENCY: Record<number, string> = { 1: '每日', 5: '每周', 20: '每月', 60: '每季度' };
const STATUS: Record<string, string> = {
  QUEUED: '已排队',
  RUNNING: '运行中',
  COMPLETED: '已完成',
  FAILED: '执行失败',
  CANCELLED: '已取消',
  CANCEL_REQUESTED: '取消中',
};
type Config = Omit<SaveAsStrategyRequest, 'name'>;
type Props = {
  factorName: string;
  params: { startDate: string; endDate: string; universe?: string };
  screening?: {
    conditions: FactorCondition[];
    sortBy: string;
    sortOrder: 'asc' | 'desc';
    mode: 'save' | 'run';
  };
};

function pct(value: number) {
  return Number.isFinite(value) ? `${value > 0 ? '+' : ''}${(value * 100).toFixed(2)}%` : '—';
}
function TaskResult({ receipt }: { receipt: FactorBacktestSubmitResponse }) {
  const [status, setStatus] = useState(receipt.status);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<FactorAttributionResponse | null>(null);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const detail = await getRunDetail(receipt.runId);
        if (!active) return;
        setStatus(detail.status);
        if (detail.status === 'FAILED' || detail.status === 'CANCELLED') {
          setError(detail.failedReason || STATUS[detail.status]);
          return;
        }
        if (detail.status !== 'COMPLETED') {
          timer = setTimeout(load, 3000);
          return;
        }
        const data = await getFactorAttribution({ id: receipt.runId });
        if (active) setResult(data);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : '任务状态或归因查询失败');
      }
    };
    setError('');
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [receipt.runId, retry]);
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} alignItems="center">
        <Typography role="status">
          回测{STATUS[status] ?? status} · {receipt.runId}
        </Typography>
        <Button component={Link} to={`/backtest/runs/${receipt.runId}`}>
          查看回测
        </Button>
      </Stack>
      {error && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => setRetry((i) => i + 1)}>
              重试
            </Button>
          }
        >
          {error}
        </Alert>
      )}
      {result && (
        <>
          <Typography variant="subtitle2">
            因子归因 · 总收益 {pct(result.totalReturn)} · 残差收益 {pct(result.residualReturn)}
          </Typography>
          {result.factorContributions.length === 0 ? (
            <Alert severity="info">暂无可用的持仓归因数据</Alert>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>因子</TableCell>
                  <TableCell align="right">平均暴露</TableCell>
                  <TableCell align="right">收益贡献</TableCell>
                  <TableCell align="right">贡献占比</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {result.factorContributions.map((item) => (
                  <TableRow key={item.factorName}>
                    <TableCell>{item.label}</TableCell>
                    <TableCell align="right">{item.avgExposure}</TableCell>
                    <TableCell align="right">{pct(item.returnContribution)}</TableCell>
                    <TableCell align="right">
                      {result.totalReturn === 0 ? '—' : `${item.contributionPct}%`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </Stack>
  );
}

export function FactorBacktestPanel(props: Props) {
  return <TaskForm key={JSON.stringify(props)} {...props} />;
}

function TaskForm({ factorName, params, screening }: Props) {
  const [universe, setUniverse] = useState(params.universe ?? '');
  const [start, setStart] = useState(params.startDate);
  const [end, setEnd] = useState(params.endDate);
  const [rebalanceDays, setDays] = useState(20);
  const [topN, setTopN] = useState('50');
  const [weight, setWeight] = useState<'equal_weight' | 'factor_weight'>('equal_weight');
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [run, setRun] = useState<{ receipt: FactorBacktestSubmitResponse; config: Config } | null>(
    null
  );
  const saveOnly = screening?.mode === 'save';
  const validN = Number.isInteger(Number(topN)) && Number(topN) >= 5 && Number(topN) <= 100;
  const config: Config = {
    conditions: screening?.conditions ?? [{ factorName, operator: 'top_pct', percent: 100 }],
    universe: universe || undefined,
    sortBy: screening?.sortBy || factorName,
    sortOrder: screening?.sortOrder ?? 'desc',
    weightMethod: weight,
    topN: Number(topN),
    rebalanceDays,
  };
  async function submit(save: boolean) {
    if (pending) return;
    setPending(true);
    setError('');
    setSaved('');
    try {
      if (save) {
        await saveFactorAsStrategy({ ...(run?.config ?? config), name: name.trim() });
        setSaved('已成功保存为策略');
      } else {
        const receipt = await submitFactorBacktest({ ...config, startDate: start, endDate: end });
        setRun({ receipt, config });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : save ? '保存失败' : '回测提交失败');
    } finally {
      setPending(false);
    }
  }
  const validPool = Object.prototype.hasOwnProperty.call(BACKTEST_POOLS, universe);
  const validPeriod = !!start && !!end && start <= end;
  return (
    <Stack spacing={2} sx={{ p: 2 }}>
      {screening && (
        <Alert severity="info">
          按当前 {screening.conditions.length} 条因子条件动态选股，按 {config.sortBy}{' '}
          {config.sortOrder === 'asc' ? '升序' : '降序'}取前 N 只。不会固定当前页或勾选的股票名单。
        </Alert>
      )}
      {!saveOnly &&
        (screening ? (
          <Stack direction="row" spacing={2}>
            <DatePicker
              label="回测开始"
              value={start ? dayjs(start) : null}
              onChange={(v) => setStart(v?.format('YYYYMMDD') ?? '')}
              maxDate={dayjs()}
            />
            <DatePicker
              label="回测结束"
              value={end ? dayjs(end) : null}
              onChange={(v) => setEnd(v?.format('YYYYMMDD') ?? '')}
              maxDate={dayjs()}
            />
          </Stack>
        ) : (
          <Typography variant="subtitle2">
            因子回测 · {fmtTradeDate(start)} 至 {fmtTradeDate(end)} · {factorName} 降序
          </Typography>
        ))}
      {!saveOnly && !validPeriod && <Alert severity="warning">请检查回测日期范围</Alert>}
      {!validPool && <Alert severity="warning">当前股票池暂不支持回测与保存策略</Alert>}
      <Stack direction="row" useFlexGap flexWrap="wrap" spacing={2}>
        <TextField
          select
          size="small"
          label="股票池"
          disabled={!!screening}
          value={universe}
          onChange={(e) => setUniverse(e.target.value)}
          sx={{ minWidth: 150 }}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
        >
          {Object.entries(BACKTEST_POOLS).map(([code, label]) => (
            <MenuItem key={code} value={code}>
              {label}
            </MenuItem>
          ))}
          {!validPool && (
            <MenuItem disabled value={universe}>
              {universe}
            </MenuItem>
          )}
        </TextField>
        <TextField
          select
          size="small"
          label="调仓频率"
          value={rebalanceDays}
          onChange={(e) => setDays(Number(e.target.value))}
          sx={{ minWidth: 120 }}
        >
          {Object.entries(FREQUENCY).map(([days, label]) => (
            <MenuItem key={days} value={Number(days)}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          label="选股数 Top N"
          type="number"
          value={topN}
          size="small"
          onChange={(e) => setTopN(e.target.value)}
          error={!validN}
          helperText={!validN ? '请输入 5 至 100 的整数' : ''}
          sx={{ width: 150 }}
        />
        <TextField
          select
          size="small"
          label="权重方式"
          value={weight}
          sx={{ minWidth: 125 }}
          onChange={(e) =>
            setWeight(e.target.value === 'factor_weight' ? 'factor_weight' : 'equal_weight')
          }
        >
          <MenuItem value="equal_weight">等权</MenuItem>
          <MenuItem value="factor_weight">因子加权</MenuItem>
        </TextField>
        {!saveOnly && (
          <Button
            variant="contained"
            disabled={pending || !validPool || !validN || !validPeriod}
            onClick={() => submit(false)}
          >
            提交回测
          </Button>
        )}
      </Stack>
      {run && (
        <>
          <Typography variant="body2">
            上次提交 · {BACKTEST_POOLS[run.config.universe ?? '']} · 前 {run.config.topN} 只 ·{' '}
            {FREQUENCY[run.config.rebalanceDays ?? 20]}调仓 ·{' '}
            {run.config.weightMethod === 'equal_weight' ? '等权' : '因子加权'}
          </Typography>
          <TaskResult key={run.receipt.runId} receipt={run.receipt} />
        </>
      )}
      {(saveOnly || run) && (
        <Stack direction="row" spacing={2} alignItems="center">
          <TextField
            size="small"
            label="策略名称"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            variant="outlined"
            disabled={pending || !name.trim() || (!run && (!validN || !validPool))}
            onClick={() => submit(true)}
          >
            保存为策略
          </Button>
          {run && <Typography variant="caption">保存上次提交的配置</Typography>}
        </Stack>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {saved && <Alert severity="success">{saved}</Alert>}
    </Stack>
  );
}
