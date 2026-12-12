import type { FactorDef, OrthogonalizeResult, OrthogonalizeRequest } from 'src/api/factor';

import dayjs from 'dayjs';
import { useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import InputLabel from '@mui/material/InputLabel';
import CardContent from '@mui/material/CardContent';
import FormControl from '@mui/material/FormControl';

import { fmtTradeDate } from 'src/utils/format-time';

import { orthogonalizeFactors } from 'src/api/factor';

import { DatePicker } from 'src/components/date-picker';

import { METHODOLOGY } from '../methodology';
import { EmptyGuide } from '../shared/empty-guide';
import { ResultCard } from '../shared/result-card';
import { ResultActions } from '../shared/result-actions';
import { defaultTradeDate } from '../../factor-trade-date';
import { CorrelationTable } from '../shared/correlation-table';
import { useAdvancedAnalysisRun } from '../use-advanced-analysis-run';

import type { AnalysisHistoryItem } from '../use-analysis-history';

// ----------------------------------------------------------------------

type Props = {
  allFactors: FactorDef[];
  universe: string;
  factors: string[];
  onFactorsCommit: (v: string[]) => void;
  onHistorySave: (entry: Omit<AnalysisHistoryItem, 'id' | 'createdAt'>) => void;
  /** 来自 history 抽屉的回填请求 */
  prefillRequest: OrthogonalizeRequest | null;
};

export function OrthogonalizePanel({
  allFactors,
  universe,
  factors,
  onFactorsCommit,
  onHistorySave,
  prefillRequest,
}: Props) {
  const [tradeDate, setTradeDate] = useState<dayjs.Dayjs>(() => defaultTradeDate());
  const [method, setMethod] = useState<'regression' | 'symmetric'>('regression');

  const { data, loading, error, run, elapsedMs } = useAdvancedAnalysisRun<
    OrthogonalizeRequest,
    OrthogonalizeResult
  >(orthogonalizeFactors, '正交化失败');

  // 来自历史的回填
  useEffect(() => {
    if (!prefillRequest) return;
    if (prefillRequest.tradeDate) {
      setTradeDate(dayjs(prefillRequest.tradeDate, 'YYYYMMDD'));
    }
    if (prefillRequest.method === 'regression' || prefillRequest.method === 'symmetric') {
      setMethod(prefillRequest.method);
    }
  }, [prefillRequest]);

  const canRun = factors.length >= 2 && factors.length <= 20 && tradeDate.isValid();
  const runDisabledReason = canRun ? '' : '请选择 2 至 20 个因子和有效的分析日期';

  const handleRun = useCallback(async () => {
    const req: OrthogonalizeRequest = {
      factorNames: factors,
      tradeDate: tradeDate.format('YYYYMMDD'),
      universe: universe || undefined,
      method,
    };
    const res = await run(req);
    onHistorySave({
      type: 'orthogonalize',
      request: req,
      summary: res
        ? `${factors.length} 因子 · ${method} · ${tradeDate.format('YYYY-MM-DD')}`
        : '运行失败',
      status: res ? 'success' : 'error',
      elapsedMs: null,
    });
  }, [factors, tradeDate, universe, method, run, onHistorySave]);

  const handleCopy = useCallback(() => {
    if (!data) return;
    void navigator.clipboard?.writeText(JSON.stringify(data, null, 2));
  }, [data]);

  const subtitle = useMemo(() => {
    if (!data) return null;
    const elapsed = elapsedMs ? `${(elapsedMs / 1000).toFixed(1)}s` : '';
    return `${data.method === 'regression' ? '回归正交' : '对称正交'} · 共同股票 ${data.factorValues.stockCount} 只 · 交易日 ${fmtTradeDate(data.tradeDate)} · 因子数 ${data.originalCorrelation.factors.length}${elapsed ? ` · 耗时 ${elapsed}` : ''}`;
  }, [data, elapsedMs]);

  return (
    <Box>
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{ alignItems: { xs: 'stretch', sm: 'center' }, flexWrap: 'wrap' }}
          >
            <DatePicker label="分析日期" value={tradeDate} onChange={(v) => v && setTradeDate(v)} />
            <FormControl size="small" sx={{ width: { xs: '100%', sm: 180 } }}>
              <InputLabel>正交方法</InputLabel>
              <Select
                value={method}
                label="正交方法"
                onChange={(e) => setMethod(e.target.value as typeof method)}
              >
                <MenuItem value="regression">回归正交</MenuItem>
                <MenuItem value="symmetric">对称正交</MenuItem>
              </Select>
            </FormControl>
            <Box sx={{ flexGrow: 1, display: { xs: 'none', sm: 'block' } }} />
            <Box
              sx={{
                display: 'flex',
                justifyContent: { sm: 'flex-end' },
                width: { xs: '100%', sm: 'auto' },
              }}
            >
              <Tooltip title={runDisabledReason} placement="top">
                <Box
                  component="span"
                  sx={{ display: 'inline-flex', width: { xs: '100%', sm: 'auto' } }}
                >
                  <Button
                    variant="contained"
                    onClick={handleRun}
                    disabled={!canRun || loading}
                    sx={{ width: { xs: '100%', sm: 'auto' } }}
                  >
                    {loading ? '运行中…' : '执行正交化'}
                  </Button>
                </Box>
              </Tooltip>
            </Box>
          </Stack>
        </CardContent>
      </Card>

      {loading && <Skeleton variant="rectangular" height={280} sx={{ borderRadius: 2 }} />}

      {!loading && error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {!loading && !data && !error && (
        <EmptyGuide
          title="开始你的第一次正交化分析"
          steps={[
            '在顶部上下文条选择 ≥2 个因子',
            '选择分析日期与正交方法',
            '点击「执行正交化」查看冗余度',
          ]}
        />
      )}

      {data && (
        <Stack spacing={3}>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={3}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <ResultCard
                title="正交化前 · 相关性矩阵"
                methodology={METHODOLOGY.orthogonalize}
                subtitle={subtitle}
                actions={
                  <ResultActions
                    onCopy={handleCopy}
                    nextActions={[
                      {
                        key: 'commit-factors',
                        label: '将原始因子用于后续分析',
                        onClick: () => onFactorsCommit(data.originalCorrelation.factors),
                      },
                    ]}
                  />
                }
              >
                <CorrelationTable {...data.originalCorrelation} />
              </ResultCard>
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <ResultCard title="正交化后 · 相关性矩阵">
                <CorrelationTable {...data.orthogonalCorrelation} />
              </ResultCard>
            </Box>
          </Stack>
        </Stack>
      )}
    </Box>
  );
}
