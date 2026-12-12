import type { BacktestRunListItem } from 'src/api/backtest';

import { useRef, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Autocomplete from '@mui/material/Autocomplete';

import { fDate, fmtTradeDate } from 'src/utils/format-time';

import { listRuns, getRunDetail } from 'src/api/backtest';

type Run = Pick<
  BacktestRunListItem,
  'runId' | 'name' | 'strategyType' | 'startDate' | 'endDate' | 'createdAt'
>;

type Props = {
  runId: string;
  onChange: (runId: string) => void;
  onValidChange?: (valid: boolean) => void;
  allowManual?: boolean;
};

const PAGE_SIZE = 30;
function runLabel(run: Run) {
  return `${run.name ?? run.strategyType} · ${fmtTradeDate(run.startDate)}~${fmtTradeDate(run.endDate)} · ${run.runId.slice(-6)}`;
}

export function CompletedRunPicker({ runId, onChange, onValidChange, allowManual = false }: Props) {
  const [items, setItems] = useState<Run[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [keyword, setKeyword] = useState('');
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [manualMode, setManualMode] = useState(allowManual && !!runId);
  const [manualInput, setManualInput] = useState(false);
  const [chosen, setChosen] = useState<Run | null>(null);
  const [detailError, setDetailError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const key = runId.trim();
  const selected = chosen?.runId === key ? chosen : null;
  const lookup = key && !manualInput && !selected ? key : '';

  // 列表之外的初始 ID 也必须核对权限及完成状态；手输 ID 由生成弹窗提交前再次校验。
  useEffect(() => {
    setDetailError('');
    if (!lookup) return undefined;
    let active = true;
    async function restore() {
      try {
        const detail = await getRunDetail(lookup);
        if (detail?.runId !== lookup || detail.status !== 'COMPLETED')
          throw new Error('仅能使用已完成的回测生成报告，请重新选择。');
        if (active) setChosen(detail);
      } catch (err) {
        if (active) setDetailError(err instanceof Error ? err.message : '无法读取回测详情');
      }
    }
    void restore();
    return () => {
      active = false;
    };
  }, [lookup, attempt]);

  const requestId = useRef(0);
  const fetchList = useCallback(async (kw: string, page = 1) => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    if (page === 1) {
      setItems([]);
      setNextPage(null);
    }
    try {
      const res = await listRuns({
        pageSize: PAGE_SIZE,
        status: 'COMPLETED',
        keyword: kw.trim() || undefined,
        ...(page > 1 ? { page } : {}),
      });
      if (id !== requestId.current) return;
      const rows = res.items.filter((item) => item.status === 'COMPLETED');
      setItems((previous) =>
        page === 1
          ? rows
          : [...new Map([...previous, ...rows].map((item) => [item.runId, item])).values()]
      );
      setNextPage(page * (res.pageSize || PAGE_SIZE) < res.total ? page + 1 : null);
    } catch (err) {
      if (id === requestId.current)
        setError(err instanceof Error ? err.message : '加载回测运行失败');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void fetchList('');
    return () => {
      requestId.current += 1;
    };
  }, [fetchList]);

  const valid = selected !== null || (manualMode && manualInput && Boolean(key));
  useEffect(() => {
    onValidChange?.(valid);
  }, [valid, onValidChange]);

  return (
    <Stack spacing={1.5}>
      {error && (
        <Alert
          severity="error"
          action={
            <Button
              size="small"
              onClick={() => fetchList(keyword, nextPage ?? 1)}
              disabled={loading}
            >
              重试
            </Button>
          }
        >
          {error}
        </Alert>
      )}
      {detailError && (
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={() => setAttempt((n) => n + 1)}>
              重试详情
            </Button>
          }
        >
          {detailError}
        </Alert>
      )}
      {!manualMode && nextPage && !error && (
        <Button size="small" disabled={loading} onClick={() => fetchList(keyword, nextPage)}>
          加载更多回测
        </Button>
      )}
      {!manualMode ? (
        <Autocomplete
          size="small"
          loading={loading}
          options={items}
          value={selected}
          inputValue={selected ? runLabel(selected) : keyword}
          clearOnBlur={false}
          getOptionLabel={runLabel}
          getOptionKey={(o) => o.runId}
          isOptionEqualToValue={(a, b) => a.runId === b.runId}
          filterOptions={(rows) => rows}
          onChange={(_, opt) => {
            setChosen(opt);
            onChange(opt?.runId ?? '');
          }}
          onInputChange={(_, kw, reason) => {
            if (reason !== 'input' && reason !== 'clear') return;
            if (key) {
              setChosen(null);
              onChange('');
            }
            setKeyword(kw);
            void fetchList(kw);
          }}
          renderOption={(props, option) => (
            <Box component="li" {...props} key={option.runId}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="body2" noWrap>
                  {option.name ?? option.strategyType}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {fmtTradeDate(option.startDate)} ~ {fmtTradeDate(option.endDate)} ·{' '}
                  {fDate(option.createdAt)} · {option.runId.slice(-6)}
                </Typography>
              </Box>
            </Box>
          )}
          renderInput={(params) => (
            <TextField {...params} label="选择回测运行" placeholder="输入回测名称搜索" required />
          )}
          noOptionsText={error ? '回测运行加载失败' : keyword ? '无匹配回测' : '尚无回测记录'}
        />
      ) : (
        <TextField
          size="small"
          label="回测运行 ID（手动）"
          helperText="仅支持已完成的回测，提交时将校验状态。切回下拉时会清除列表外的 ID。"
          value={runId}
          onChange={(e) => {
            setManualInput(true);
            setChosen(null);
            onChange(e.target.value);
          }}
          fullWidth
          required
        />
      )}
      {allowManual && (
        <Typography
          component="button"
          type="button"
          variant="caption"
          sx={{
            p: 0,
            border: 0,
            bgcolor: 'transparent',
            color: 'text.secondary',
            cursor: 'pointer',
            alignSelf: 'flex-start',
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: 'primary.main',
              outlineOffset: 2,
            },
          }}
          onClick={() => {
            if (manualMode) {
              const match = selected ?? items.find((item) => item.runId === key) ?? null;
              setManualInput(false);
              setChosen(match);
              onChange(match?.runId ?? '');
              if (!match) {
                setKeyword('');
                if (keyword) void fetchList('');
              }
            }
            setManualMode((v) => !v);
          }}
        >
          {manualMode ? '← 改用下拉选择' : '高级：手动输入 runId →'}
        </Typography>
      )}
    </Stack>
  );
}
