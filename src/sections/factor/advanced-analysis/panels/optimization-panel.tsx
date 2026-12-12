import type {
  OptimizationMode,
  FactorOptimizationRequest,
  FactorOptimizationResponse,
} from 'src/api/factor';

import { useId, useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import FormControl from '@mui/material/FormControl';
import TableContainer from '@mui/material/TableContainer';

import { useWatchlistStocks } from 'src/hooks/use-watchlist-stocks';

import { optimizeFactorPortfolio } from 'src/api/factor';

import { METHODOLOGY } from '../methodology';
import { f4, fPct, parseTsCodes } from '../utils';
import { OPTIMIZATION_MODES } from '../constants';
import { EmptyGuide } from '../shared/empty-guide';
import { ResultCard } from '../shared/result-card';
import { ResultActions } from '../shared/result-actions';
import { useAdvancedAnalysisRun } from '../use-advanced-analysis-run';
import { StockUniverseSelector } from './optimization/stock-universe-selector';

import type { AnalysisHistoryItem } from '../use-analysis-history';

// ----------------------------------------------------------------------

type Props = {
  onHistorySave: (entry: Omit<AnalysisHistoryItem, 'id' | 'createdAt'>) => void;
  prefillRequest: FactorOptimizationRequest | null;
};

export function OptimizationPanel({ onHistorySave, prefillRequest }: Props) {
  const methodLabelId = useId();
  const [source, setSource] = useState<'watchlist' | 'paste'>('watchlist');
  const [groupId, setGroupId] = useState<number | null>(null);
  const [pasteText, setPasteText] = useState('');
  const group = useWatchlistStocks(source === 'watchlist' ? groupId : null);
  const parsed = useMemo(() => parseTsCodes(pasteText), [pasteText]);
  const tsCodes = useMemo(
    () => (source === 'paste' ? parsed.valid : group.stocks.map((stock) => stock.tsCode)),
    [source, parsed.valid, group.stocks]
  );
  const [mode, setMode] = useState<OptimizationMode>('MVO');
  const [lookbackDays, setLookbackDays] = useState(252);
  const [maxWeight, setMaxWeight] = useState(1);
  const [minWeight, setMinWeight] = useState(0);
  const [riskAversion, setRiskAversion] = useState(1.0);
  const { data, loading, error, run, lastRequest, elapsedMs } = useAdvancedAnalysisRun<
    FactorOptimizationRequest,
    FactorOptimizationResponse
  >(optimizeFactorPortfolio, '组合优化失败');

  useEffect(() => {
    if (!prefillRequest) return;
    setGroupId(null);
    setSource('paste');
    setPasteText(prefillRequest.tsCodes.join('\n'));
    if (prefillRequest.mode) setMode(prefillRequest.mode);
    if (prefillRequest.lookbackDays) setLookbackDays(prefillRequest.lookbackDays);
    if (prefillRequest.maxWeight != null) setMaxWeight(prefillRequest.maxWeight);
    if (prefillRequest.minWeight != null) setMinWeight(prefillRequest.minWeight);
    if (prefillRequest.riskAversionLambda != null)
      setRiskAversion(prefillRequest.riskAversionLambda);
  }, [prefillRequest]);

  const validationMessage = () => {
    if (group.loading) return '正在加载分组股票';
    if (group.error) return '分组股票加载失败，请重试';
    if (source === 'paste' && parsed.invalid.length) return '请修正无效的股票代码';
    if (tsCodes.length < 2 || tsCodes.length > 100) return '请选择 2 至 100 只股票';
    if (
      new Set(tsCodes).size !== tsCodes.length ||
      tsCodes.some((code) => !/^\d{6}\.(SZ|SH|BJ)$/.test(code))
    )
      return '请检查股票代码及重复项';
    if (!Number.isInteger(lookbackDays) || lookbackDays < 30 || lookbackDays > 1260)
      return '回望天数应为 30 至 1260 的整数';
    if (
      !(
        minWeight >= 0 &&
        minWeight <= 1 / tsCodes.length &&
        maxWeight >= 1 / tsCodes.length &&
        maxWeight <= 1
      )
    )
      return '单只权重上下限应在 0 到 1 之间，且允许组合权重合计为 1';
    if (mode === 'MVO' && !(riskAversion >= 0.01 && riskAversion <= 100))
      return '风险厌恶系数应为 0.01 至 100';
    return '';
  };
  const reason = validationMessage();
  const canRun = !reason;

  const handleRun = useCallback(async () => {
    if (!canRun || loading) return;
    const req: FactorOptimizationRequest = {
      tsCodes,
      mode,
      lookbackDays,
      maxWeight,
      minWeight,
      ...(mode === 'MVO' ? { riskAversionLambda: riskAversion } : {}),
    };
    const res = await run(req);
    const top3 = res
      ? [...res.weights]
          .sort((a, b) => b.weight - a.weight)
          .slice(0, 3)
          .map((w) => `${w.tsCode}(${(w.weight * 100).toFixed(1)}%)`)
          .join(', ')
      : '';
    onHistorySave({
      type: 'optimization',
      request: req,
      summary: res ? `${tsCodes.length} 只 · ${mode} · Top: ${top3}` : '运行失败',
      status: res ? 'success' : 'error',
      elapsedMs: null,
    });
  }, [
    tsCodes,
    mode,
    lookbackDays,
    maxWeight,
    minWeight,
    riskAversion,
    run,
    onHistorySave,
    canRun,
    loading,
  ]);

  const handleCopy = useCallback(() => {
    if (!data) return;
    void navigator.clipboard?.writeText(JSON.stringify(data, null, 2));
  }, [data]);

  // 等权基准对照
  const equalWeightSummary = useMemo(() => {
    if (!data?.weights.length) return null;
    const eqW = 1 / data.weights.length;
    return `等权对照：每只 ${(eqW * 100).toFixed(2)}%`;
  }, [data]);

  const subtitle = useMemo(() => {
    if (!data) return null;
    const elapsed = elapsedMs ? `${(elapsedMs / 1000).toFixed(1)}s` : '';
    return `${OPTIMIZATION_MODES.find((m) => m.value === lastRequest?.mode)?.label ?? ''} · ${data.weights.length} 只${elapsed ? ` · 耗时 ${elapsed}` : ''}`;
  }, [data, elapsedMs, lastRequest]);

  return (
    <Box>
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Stack spacing={2.5}>
            <StockUniverseSelector
              source={source}
              onSourceChange={setSource}
              count={tsCodes.length}
              groupId={groupId}
              onGroupChange={setGroupId}
              loading={group.loading}
              error={group.error}
              onRetry={group.reload}
              pasteText={pasteText}
              onPasteChange={setPasteText}
              invalidTokens={parsed.invalid}
            />

            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.5}
              sx={{ alignItems: { xs: 'stretch', md: 'center' }, flexWrap: 'wrap' }}
            >
              <FormControl size="small" sx={{ width: { xs: '100%', sm: 160 } }}>
                <InputLabel id={methodLabelId}>优化方法</InputLabel>
                <Select
                  value={mode}
                  labelId={methodLabelId}
                  label="优化方法"
                  onChange={(e) => setMode(e.target.value as OptimizationMode)}
                >
                  {OPTIMIZATION_MODES.map((m) => (
                    <MenuItem key={m.value} value={m.value}>
                      {m.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                label="回望天数"
                type="number"
                value={lookbackDays}
                slotProps={{ htmlInput: { min: 30, max: 1260, step: 1 } }}
                onChange={(e) => setLookbackDays(Number(e.target.value) || 0)}
                size="small"
                sx={{ width: { xs: '100%', sm: 110 } }}
              />
              <TextField
                label="单只上限"
                type="number"
                value={maxWeight}
                onChange={(e) => setMaxWeight(Number(e.target.value) || 0)}
                size="small"
                sx={{ width: { xs: '100%', sm: 110 } }}
                slotProps={{ htmlInput: { step: 0.01, min: 0, max: 1 } }}
              />
              <TextField
                label="单只下限"
                type="number"
                value={minWeight}
                onChange={(e) => setMinWeight(Number(e.target.value) || 0)}
                size="small"
                sx={{ width: { xs: '100%', sm: 110 } }}
                slotProps={{ htmlInput: { step: 0.01, min: 0, max: 1 } }}
              />
              {mode === 'MVO' && (
                <TextField
                  label="λ 风险厌恶"
                  type="number"
                  value={riskAversion}
                  onChange={(e) => setRiskAversion(Number(e.target.value) || 0)}
                  size="small"
                  sx={{ width: { xs: '100%', sm: 110 } }}
                  slotProps={{ htmlInput: { step: 0.01, min: 0.01, max: 100 } }}
                />
              )}
              <Box sx={{ flexGrow: 1, display: { xs: 'none', md: 'block' } }} />
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: { md: 'flex-end' },
                  width: { xs: '100%', md: 'auto' },
                }}
              >
                <Tooltip title={reason} placement="top">
                  <Box
                    component="span"
                    sx={{ display: 'inline-flex', width: { xs: '100%', md: 'auto' } }}
                  >
                    <Button
                      variant="contained"
                      onClick={handleRun}
                      disabled={!canRun || loading}
                      sx={{ width: { xs: '100%', md: 'auto' } }}
                    >
                      {loading ? '运行中…' : '执行优化'}
                    </Button>
                  </Box>
                </Tooltip>
              </Box>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {loading && <Skeleton variant="rectangular" height={300} sx={{ borderRadius: 2 }} />}

      {!loading && error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {!loading && !data && !error && (
        <EmptyGuide
          title="开始组合优化"
          steps={[
            '选择股票池来源（自选股 / 手动粘贴）',
            '选择优化方法、回望天数、权重约束',
            '点击「执行优化」获取权重分配',
          ]}
        />
      )}

      {data && !loading && (
        <Stack spacing={3}>
          <ResultCard
            title="优化结果摘要"
            methodology={METHODOLOGY.optimization}
            subtitle={subtitle}
            actions={<ResultActions onCopy={handleCopy} />}
          >
            <Stack direction="row" spacing={3} sx={{ flexWrap: 'wrap', mb: 2 }}>
              <Metric label="预期收益率" value={fPct(data.portfolioMetrics.expectedReturn)} />
              <Metric label="预期波动率" value={fPct(data.portfolioMetrics.volatility)} />
              <Metric label="夏普比率" value={f4(data.portfolioMetrics.sharpe)} />
              <Metric label="分散化比率" value={f4(data.portfolioMetrics.diversificationRatio)} />
              <Metric label="有效持仓数" value={f4(data.portfolioMetrics.effectiveN)} />
            </Stack>
            {!data.converged && (
              <Alert severity="warning">
                迭代 {data.iterations} 次仍未收敛，当前结果仅供参考。
              </Alert>
            )}
            {equalWeightSummary && (
              <Typography variant="caption" color="text.secondary">
                {equalWeightSummary}
              </Typography>
            )}
          </ResultCard>

          <ResultCard title="持仓权重">
            <TableContainer sx={{ maxHeight: 480 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>股票代码</TableCell>
                    <TableCell align="right">权重</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {[...data.weights]
                    .sort((a, b) => b.weight - a.weight)
                    .map((w) => (
                      <TableRow key={w.tsCode} hover>
                        <TableCell sx={{ fontFeatureSettings: '"tnum"' }}>{w.tsCode}</TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontFeatureSettings: '"tnum"',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {fPct(w.weight)}
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </TableContainer>
          </ResultCard>
        </Stack>
      )}
    </Box>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ minWidth: 110 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
        {label}
      </Typography>
      <Typography
        variant="h6"
        sx={{
          fontFeatureSettings: '"tnum"',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}
