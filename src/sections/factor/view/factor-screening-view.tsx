import type { LocalPreset } from 'src/sections/factor/screening/use-local-presets';
import type {
  FactorDef,
  FactorCondition,
  FactorLibraryResult,
  FactorScreeningResult,
} from 'src/api/factor';

import dayjs from 'dayjs';
import { useRef, useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Dialog from '@mui/material/Dialog';
import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';

import { useRouter } from 'src/routes/hooks';

import { factorApi } from 'src/api/factor';
import { DashboardContent } from 'src/layouts/dashboard';

import { Iconify } from 'src/components/iconify';
import { StockWatchlistBatchDialog } from 'src/components/stock-watchlist-batch-dialog';

import { saveSubscriptionDraft } from 'src/sections/screener-subscription/rule-builder/draft-handoff';

import { FactorBacktestPanel } from '../factor-backtest-panel';
import {
  PAGE_SIZE,
  EMPTY_CONDITION,
  useLocalPresets,
  UNIVERSE_OPTIONS,
  validateConditions,
  pickValidConditions,
  ScreeningPresetDialog,
  useScreeningQueryState,
  ScreeningResultsWorkspace,
  ScreeningConfigurationWorkspace,
} from '../screening';

import type { ScreeningActionLogEntry } from '../screening';

// ----------------------------------------------------------------------

type ToastState = {
  open: boolean;
  severity: 'success' | 'info' | 'warning' | 'error';
  message: string;
};

export function FactorScreeningView() {
  const router = useRouter();
  const { state, patch } = useScreeningQueryState();

  const [library, setLibrary] = useState<FactorLibraryResult | null>(null);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState('');

  const [conditions, setConditions] = useState<FactorCondition[]>(() =>
    state.conditions.length > 0 ? state.conditions : [{ ...EMPTY_CONDITION }]
  );

  const [result, setResult] = useState<FactorScreeningResult | null>(null);
  const [resultSnapshot, setResultSnapshot] = useState<FactorCondition[]>([]);
  const [submittedKey, setSubmittedKey] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [task, setTask] = useState<'save' | 'run' | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [presetOpen, setPresetOpen] = useState(false);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [actionLog, setActionLog] = useState<ScreeningActionLogEntry[]>([]);
  const [toast, setToast] = useState<ToastState>({
    open: false,
    severity: 'info',
    message: '',
  });

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const { presets, save: savePresetLocal, remove: removePreset } = useLocalPresets();

  const fetchLibrary = useCallback(async () => {
    setLibraryLoading(true);
    setLibraryError('');
    try {
      const data = await factorApi.library({ enabledOnly: true });
      setLibrary(data);
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : '加载因子库失败');
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLibrary();
  }, [fetchLibrary]);

  const allFactors = useMemo<FactorDef[]>(
    () => library?.categories.flatMap((c) => c.factors) ?? [],
    [library]
  );

  const factorLabelMap = useMemo(() => {
    const m = new Map<string, string>();
    allFactors.forEach((f) => m.set(f.name, f.label));
    return m;
  }, [allFactors]);

  const validation = useMemo(() => validateConditions(conditions), [conditions]);

  const queryKey = JSON.stringify([
    conditions,
    state.tradeDate,
    state.universe,
    state.sortMode,
    state.sortBy,
    state.sortOrder,
  ]);
  const isStale = !!result && queryKey !== submittedKey;
  const blocked = !result || loading || isStale;
  const subscriptionBlocked = selected.size > 0 || !!state.universe;
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (isStale) {
      setWatchlistOpen(false);
      setTask(null);
    }
  }, [isStale]);
  const factorOptions = useMemo(
    () =>
      conditions
        .map((c) => c.factorName)
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .map((name) => ({ name, label: factorLabelMap.get(name) ?? name })),
    [conditions, factorLabelMap]
  );

  // 同步条件 -> URL（仅写入合法条件）；条件变更时同时清除上次运行错误
  useEffect(() => {
    const valid = pickValidConditions(conditions);
    patch({
      conditions: valid,
      ...(state.sortBy && !valid.some((c) => c.factorName === state.sortBy) ? { sortBy: '' } : {}),
    });
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conditions]);

  const handleRun = useCallback(
    async (targetPage = 0, paginating = false) => {
      setAttempted(true);
      if (!UNIVERSE_OPTIONS.some((v) => v.value === state.universe)) {
        setError('当前股票池不可用，请重新选择股票池');
        return;
      }
      if (
        !/^\d{8}$/.test(state.tradeDate) ||
        dayjs(state.tradeDate).format('YYYYMMDD') !== state.tradeDate
      ) {
        setError('请选择有效的选股日期');
        return;
      }
      if (!validation.ok) {
        setError(validation.global[0] ?? '请检查条件填写');
        return;
      }
      const valid = pickValidConditions(conditions);
      if (valid.length === 0) {
        setError('请至少添加一条已完整填写的有效条件');
        return;
      }

      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      const seq = ++requestSeqRef.current;

      setLoading(true);
      setError('');

      try {
        const data = await factorApi.screening({
          conditions: valid,
          tradeDate: state.tradeDate,
          universe: state.universe || undefined,
          sortBy: state.sortMode === 'single' && state.sortBy ? state.sortBy : undefined,
          sortOrder: state.sortOrder,
          page: targetPage + 1,
          pageSize: PAGE_SIZE,
        });

        if (ac.signal.aborted || seq !== requestSeqRef.current) return;
        setResult(data);
        setResultSnapshot(valid);
        setSubmittedKey(queryKey);
        setPage(targetPage);
        if (!paginating) setSelected(new Set());
        setActionLog((prev) => [
          {
            time: new Date().toLocaleTimeString(),
            message: `运行选股成功，命中 ${data.total} 只`,
            severity: 'success',
          },
          ...prev.slice(0, 19),
        ]);
      } catch (err) {
        if (ac.signal.aborted) return;
        setError(err instanceof Error ? err.message : '选股失败');
      } finally {
        if (seq === requestSeqRef.current) setLoading(false);
      }
    },
    [conditions, state, validation, queryKey]
  );

  const handlePageChange = useCallback(
    (newPage: number) => {
      if (!blocked) void handleRun(newPage, true);
    },
    [handleRun, blocked]
  );

  const toggleRow = useCallback((tsCode: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(tsCode)) next.delete(tsCode);
      else next.add(tsCode);
      return next;
    });
  }, []);

  const toggleAll = useCallback(
    (next: boolean) => {
      if (!result) return;
      setSelected((prev) => {
        const set = new Set(prev);
        if (next) result.items.forEach((it) => set.add(it.tsCode));
        else result.items.forEach((it) => set.delete(it.tsCode));
        return set;
      });
    },
    [result]
  );

  const handleReset = useCallback(() => {
    abortRef.current?.abort();
    requestSeqRef.current += 1;
    setLoading(false);
    setTask(null);
    setWatchlistOpen(false);
    setAttempted(false);
    setSubmittedKey('');
    setConditions([{ ...EMPTY_CONDITION }]);
    setResult(null);
    setResultSnapshot([]);
    setSelected(new Set());
    setPage(0);
    setError('');
  }, []);

  const handleLoadPreset = useCallback(
    (preset: LocalPreset) => {
      setConditions(
        preset.state.conditions.length > 0 ? preset.state.conditions : [{ ...EMPTY_CONDITION }]
      );
      patch({
        tradeDate: preset.state.tradeDate,
        universe: preset.state.universe,
        sortMode: preset.state.sortMode,
        sortBy: preset.state.sortBy,
        sortOrder: preset.state.sortOrder,
        tradeConstraints: preset.state.tradeConstraints,
      });
      setToast({
        open: true,
        severity: 'success',
        message: `已加载预设「${preset.name}」`,
      });
    },
    [patch]
  );

  const handleSavePreset = useCallback(
    (name: string) => {
      const res = savePresetLocal(name, {
        ...state,
        conditions: pickValidConditions(conditions),
      });
      if (!res.ok) {
        setToast({
          open: true,
          severity: 'warning',
          message: res.reason ?? '保存失败',
        });
      } else {
        setToast({
          open: true,
          severity: 'success',
          message: `已保存预设「${name}」`,
        });
      }
    },
    [savePresetLocal, state, conditions]
  );

  const targetTsCodes = useMemo(() => {
    if (!result) return [];
    if (selected.size > 0) return Array.from(selected);
    return Array.from(new Set(result.items.map((it) => it.tsCode)));
  }, [result, selected]);

  const handleAddToWatchlist = useCallback(() => {
    if (blocked || targetTsCodes.length === 0) return;
    setWatchlistOpen(true);
  }, [targetTsCodes.length, blocked]);

  const handleCreateSubscription = useCallback(() => {
    if (blocked || subscriptionBlocked) return;
    const operatorMap = {
      gt: 'GT',
      gte: 'GTE',
      lt: 'LT',
      lte: 'LTE',
      between: 'BETWEEN',
      top_pct: 'TOP_PERCENT',
      bottom_pct: 'BOTTOM_PERCENT',
    } as const;
    const validConditions = pickValidConditions(conditions);
    if (validConditions.length === 0) {
      setToast({ open: true, severity: 'warning', message: '请先添加并运行至少一条有效因子条件' });
      return;
    }

    saveSubscriptionDraft({
      source: 'factor',
      name: '因子选股订阅',
      ruleSpec: {
        type: 'FACTOR_SCREENING',
        version: 1,
        universe: { type: 'ALL_A', excludeSt: false, excludeSuspended: false, excludeBse: false },
        conditions: validConditions.map((condition) => ({
          factorId: condition.factorName,
          operator: operatorMap[condition.operator],
          value:
            condition.operator === 'between'
              ? [condition.min, condition.max]
              : condition.operator === 'top_pct' || condition.operator === 'bottom_pct'
                ? condition.percent
                : condition.value,
        })),
        ...(state.sortMode === 'single' && state.sortBy ? { sortBy: state.sortBy } : {}),
        ...(state.sortMode === 'single' && state.sortBy
          ? { sortOrder: state.sortOrder === 'asc' ? 'ASC' : 'DESC' }
          : {}),
      },
    });
    router.push('/stock/subscription/new?source=factor');
  }, [conditions, router, blocked, subscriptionBlocked, state]);

  const factorColumns = useMemo(
    () =>
      resultSnapshot
        .map((c) => c.factorName)
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i),
    [resultSnapshot]
  );

  return (
    <DashboardContent>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ mb: 3, flexWrap: 'wrap', gap: 1 }}
      >
        <Box>
          <Typography component="h1" variant="h4">
            因子选股
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            研究工作台 · 在指定交易日的因子横截面里筛选候选股票
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            size="small"
            startIcon={<Iconify icon="solar:notebook-bookmark-bold" width={16} />}
            onClick={() => setPresetOpen(true)}
          >
            预设
          </Button>
        </Stack>
      </Stack>

      <ScreeningConfigurationWorkspace
        state={state}
        factorOptions={factorOptions}
        loading={loading}
        isStale={isStale}
        onQueryChange={patch}
        onRun={() => handleRun(0)}
        onReset={handleReset}
        libraryError={libraryError}
        libraryLoading={libraryLoading}
        onRetryLibrary={fetchLibrary}
        conditions={conditions}
        allFactors={allFactors}
        validation={attempted ? validation : { ok: true, rows: [], global: [] }}
        onConditionsChange={setConditions}
        universeSize={result?.summary?.universeSize}
        conditionPassCounts={isStale ? undefined : result?.conditionPassCounts}
        error={error}
      />

      <ScreeningResultsWorkspace
        result={result}
        loading={loading}
        factorColumns={factorColumns}
        factorLabelMap={factorLabelMap}
        page={page}
        onPageChange={handlePageChange}
        selected={selected}
        onToggleRow={toggleRow}
        onToggleAll={toggleAll}
        isStale={isStale}
        resultSnapshot={resultSnapshot}
        allFactors={allFactors}
        actionLog={actionLog}
        canSavePreset={pickValidConditions(conditions).length > 0}
        onClearSelection={() => setSelected(new Set())}
        onAddToWatchlist={handleAddToWatchlist}
        onSavePreset={() => setPresetOpen(true)}
        subscriptionBlocked={subscriptionBlocked}
        onSaveStrategy={() => {
          if (!blocked) setTask('save');
        }}
        onQuickBacktest={() => {
          if (!blocked) setTask('run');
        }}
        onCreateSubscription={handleCreateSubscription}
      />

      <Box sx={{ mt: 4, py: 2, textAlign: 'center' }}>
        <Typography variant="caption" sx={{ color: 'text.disabled' }}>
          数据来源：Tushare · 仅供参考，不构成投资建议
        </Typography>
      </Box>

      <ScreeningPresetDialog
        open={presetOpen}
        presets={presets}
        onClose={() => setPresetOpen(false)}
        onSave={handleSavePreset}
        onLoad={handleLoadPreset}
        onRemove={removePreset}
      />

      {task && !blocked && (
        <Dialog
          open
          maxWidth="md"
          fullWidth
          onClose={() => setTask(null)}
          aria-labelledby="factor-action-title"
        >
          <DialogTitle id="factor-action-title">
            {task === 'save' ? '保存选股条件为策略' : '按因子条件快速回测'}
          </DialogTitle>
          <DialogContent>
            <FactorBacktestPanel
              factorName={resultSnapshot[0].factorName}
              params={{
                startDate: dayjs(state.tradeDate).subtract(1, 'year').format('YYYYMMDD'),
                endDate: state.tradeDate,
                universe: state.universe,
              }}
              screening={{
                conditions: resultSnapshot,
                mode: task,
                sortBy: state.sortBy || resultSnapshot[0].factorName,
                sortOrder: state.sortOrder,
              }}
            />
          </DialogContent>
          <DialogActions>
            <Button color="inherit" onClick={() => setTask(null)}>
              关闭
            </Button>
          </DialogActions>
        </Dialog>
      )}
      <StockWatchlistBatchDialog
        open={watchlistOpen && !blocked}
        tsCodes={targetTsCodes}
        onClose={() => setWatchlistOpen(false)}
        onSuccess={(added, skipped) => {
          setActionLog((prev) => [
            {
              time: new Date().toLocaleTimeString(),
              message: `加入自选股：成功 ${added} 只 / 跳过 ${skipped} 只`,
              severity: 'success',
            },
            ...prev.slice(0, 19),
          ]);
          setToast({
            open: true,
            severity: 'success',
            message: `已加入自选股 ${added} 只（跳过 ${skipped} 只）`,
          });
        }}
      />

      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
        onClose={() => setToast((t) => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={toast.severity} variant="filled" sx={{ width: '100%' }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </DashboardContent>
  );
}
