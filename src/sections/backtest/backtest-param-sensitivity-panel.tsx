import type {
  SweepMetric,
  ParamSensitivityResult,
  ParamSensitivityCreateResponse,
} from 'src/api/backtest';

import { useMemo, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import { useTheme } from '@mui/material/styles';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import FormControl from '@mui/material/FormControl';
import TableContainer from '@mui/material/TableContainer';
import LinearProgress from '@mui/material/LinearProgress';

import { getAShareReturnTextColor } from 'src/utils/market-color';

import { createParamSensitivity, getParamSensitivityResult } from 'src/api/backtest';

import { Chart, useChart } from 'src/components/chart';

import { sweepRows, buildSweep } from './param-sweep';
import { WalkForwardParamSpaceEditor } from './walk-forward-param-space-editor';

import type { ParamSearchSpaceItemLocal } from './types';
import type { ParamDefinition } from './walk-forward-param-space-editor';

// ----------------------------------------------------------------------

// Default param definitions for common strategy types
const MA_PARAMS: ParamDefinition[] = [
  { key: 'shortWindow', label: '短期均线周期', defaultMin: 3, defaultMax: 9, defaultStep: 1 },
  { key: 'longWindow', label: '长期均线周期', defaultMin: 10, defaultMax: 60, defaultStep: 5 },
];
const METRICS: Record<SweepMetric, string> = {
  sharpeRatio: '夏普比率',
  annualizedReturn: '年化收益',
  totalReturn: '总收益',
  maxDrawdown: '最大回撤（最小化）',
  sortinoRatio: '索提诺比率',
};

interface BacktestParamSensitivityPanelProps {
  runId: string;
  strategyType?: string;
}

function fNum(v: number | null, d = 2) {
  if (v == null) return '--';
  return v.toFixed(d);
}

export function getParamSensitivityValueColor(metric: string, value: number | null) {
  if (metric === 'annualizedReturn' || metric === 'totalReturn')
    return getAShareReturnTextColor(value);
  if (value == null || !Number.isFinite(value) || value === 0) return 'text.secondary';
  return value > 0 ? 'success.main' : 'error.main';
}

export function BacktestParamSensitivityPanel({
  runId,
  strategyType = 'MA_CROSS_SINGLE',
}: BacktestParamSensitivityPanelProps) {
  if (strategyType !== 'MA_CROSS_SINGLE')
    return <Alert severity="info">当前策略没有两个可用于扫描的数值参数，暂不支持二维扫描。</Alert>;
  return <SweepPanel key={runId} runId={runId} />;
}
function SweepPanel({ runId }: { runId: string }) {
  const theme = useTheme();
  const [paramSpace, setParamSpace] = useState<Record<string, ParamSearchSpaceItemLocal>>({});
  const [metric, setMetric] = useState<SweepMetric>('sharpeRatio');

  const [submitRes, setSubmitRes] = useState<ParamSensitivityCreateResponse | null>(null);
  const [result, setResult] = useState<ParamSensitivityResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState('');

  const grid = buildSweep(paramSpace);
  const handleSubmit = async () => {
    if (!grid.axes || submitting || polling) return;
    setSubmitting(true);
    setError('');
    setResult(null);
    setSubmitRes(null);
    try {
      const res = await createParamSensitivity({ runId, ...grid.axes, metric });
      setSubmitRes(res);
      setPolling(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交参数扫描失败');
    } finally {
      setSubmitting(false);
    }
  };
  useEffect(() => {
    if (!submitRes || !polling) return undefined;
    let active = true;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function poll(sweepId: string) {
      try {
        const res = await getParamSensitivityResult(sweepId);
        if (!active) return;
        if (res.status === 'COMPLETED') {
          setResult(res);
          setPolling(false);
          return;
        }
        if (res.status === 'FAILED') {
          setError('参数扫描任务失败');
          setPolling(false);
          setSubmitRes(null);
          return;
        }
        if (res.status === 'PARTIAL') setResult(res);
        if (++attempts >= 60) {
          setError('扫描暂未全部完成，可稍后刷新结果');
          setPolling(false);
          return;
        }
        timer = setTimeout(() => poll(sweepId), 3000);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : '查询失败');
          setPolling(false);
        }
      }
    }
    timer = setTimeout(() => poll(submitRes.sweepId), 3000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [submitRes, polling]);
  const paramXKey = result?.paramX.key ?? '';
  const paramYKey = result?.paramY.key ?? '';
  const heatmapSeries = useMemo(
    () =>
      result?.paramY.values.map((yVal, yi) => ({
        name: `${result.paramY.key}=${yVal}`,
        data: result.paramX.values.map((xVal, xi) => ({
          x: String(xVal),
          y: result.heatmap[xi]?.[yi] ?? null,
        })),
      })) ?? [],
    [result]
  );
  const flatRows = useMemo(() => (result ? sweepRows(result) : []), [result]);
  const bestRow = flatRows.find((row) => row.isBest);

  const heatmapOptions = useChart({
    chart: { type: 'heatmap', toolbar: { show: false }, animations: { enabled: false } },
    dataLabels: { enabled: false },
    colors: [theme.palette.primary.main],
    xaxis: { title: { text: paramXKey } },
    yaxis: { title: { text: paramYKey } },
    tooltip: { y: { formatter: (v: number | null) => fNum(v, 4) } },
  });

  return (
    <Box sx={{ p: 3 }}>
      {/* Step 1: Strategy type + param space */}
      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600 }}>
            步骤 1：配置参数扫描范围
          </Typography>

          <Typography variant="body2" sx={{ mb: 2 }}>
            均线择时 · 两个参数均需为正整数，最多扫描 100 组。
          </Typography>
          <Box component="fieldset" disabled={submitting || polling} sx={{ border: 0, m: 0, p: 0 }}>
            <WalkForwardParamSpaceEditor
              availableParams={MA_PARAMS}
              value={paramSpace}
              onChange={setParamSpace}
            />
          </Box>
          {grid.error && Object.keys(paramSpace).length > 0 && (
            <Alert severity="warning">{grid.error}</Alert>
          )}
          <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
            <FormControl size="small" sx={{ width: 180 }}>
              <InputLabel id="sweep-metric">优化指标</InputLabel>
              <Select
                labelId="sweep-metric"
                label="优化指标"
                value={metric}
                onChange={(e) => setMetric(e.target.value as SweepMetric)}
                disabled={submitting || polling}
              >
                {Object.entries(METRICS).map(([value, label]) => (
                  <MenuItem key={value} value={value}>
                    {label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Button
              variant="contained"
              onClick={handleSubmit}
              loading={submitting}
              disabled={submitting || polling || !grid.axes}
            >
              {submitting ? '提交中…' : '提交扫描'}
            </Button>
          </Box>
        </CardContent>
      </Card>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
          {submitRes && (
            <Button
              onClick={() => {
                setError('');
                setPolling(true);
              }}
            >
              刷新结果
            </Button>
          )}
        </Alert>
      )}

      {/* Polling indicator */}
      {(polling || submitting) && submitRes && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="body2" sx={{ mb: 1 }}>
              扫描进行中…（共 {submitRes.totalCombinations} 次回测）
            </Typography>
            <LinearProgress />
          </CardContent>
        </Card>
      )}

      {/* Step 2: Results */}
      {result && flatRows.length > 0 && (
        <>
          <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600 }}>
            步骤 2：扫描结果
          </Typography>

          {/* Heatmap (2 params only) */}
          {heatmapSeries.length > 0 && (
            <Card sx={{ mb: 3 }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600 }}>
                  参数热力图（Y轴 = {paramYKey}，X轴 = {paramXKey}）
                </Typography>
                <Chart
                  type="heatmap"
                  series={heatmapSeries}
                  options={heatmapOptions}
                  sx={{ height: 360 }}
                />
              </CardContent>
            </Card>
          )}

          {/* Result table */}
          <Card>
            <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
              <Box sx={{ px: 2, py: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  {result.status === 'PARTIAL' ? '部分结果' : '全部结果'}（{flatRows.length} 组）
                </Typography>
                {bestRow && (
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    · 最优：{paramXKey}={String(bestRow.xVal)}
                    {paramYKey ? `, ${paramYKey}=${String(bestRow.yVal)}` : ''}
                  </Typography>
                )}
              </Box>
              <Divider />
              <TableContainer sx={{ maxHeight: 400 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>{paramXKey}</TableCell>
                      {paramYKey && <TableCell>{paramYKey}</TableCell>}
                      <TableCell align="right">{METRICS[result.metric]}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {flatRows.map((row, idx) => {
                      const isBest = row === bestRow;
                      return (
                        <TableRow
                          key={idx}
                          hover
                          sx={{ bgcolor: isBest ? 'success.lighter' : undefined }}
                        >
                          <TableCell sx={{ fontWeight: isBest ? 700 : undefined }}>
                            {String(row.xVal)} {isBest ? '★' : ''}
                          </TableCell>
                          {paramYKey && (
                            <TableCell sx={{ fontWeight: isBest ? 700 : undefined }}>
                              {String(row.yVal ?? '--')}
                            </TableCell>
                          )}
                          <TableCell
                            align="right"
                            sx={{
                              color: getParamSensitivityValueColor(result.metric, row.value),
                            }}
                          >
                            {fNum(row.value)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </>
      )}

      {!result && !submitting && !polling && (
        <Box
          sx={{
            height: 180,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px dashed',
            borderColor: 'divider',
            borderRadius: 2,
          }}
        >
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            配置参数搜索范围后，点击「提交扫描」
          </Typography>
        </Box>
      )}
    </Box>
  );
}
