import type { StockSearchItem } from 'src/api/stock';
import type {
  LimitListItem,
  LimitListMeta,
  LimitSummaryDay,
  LimitNextDayResponse,
} from 'src/api/alert';

import { useRef, useMemo, useState, useEffect, useCallback } from 'react';

import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';

import { fDate } from 'src/utils/format-time';
import { preferredScrollBehavior } from 'src/utils/scroll-behavior';

import { DashboardContent } from 'src/layouts/dashboard';
import { fetchLimitList, fetchLimitSummary, fetchLimitNextDayPerf } from 'src/api/alert';

import { stockItemFromCode } from 'src/components/stock-search-autocomplete';

import { AlertLimitFilterBar } from '../limit/filter-bar';
import { AlertLimitTopSummary } from '../limit/top-summary';
import { AlertLimitHistoryTab } from '../limit/history-tab';
import { AlertLimitStockDrawer } from '../limit/stock-drawer';
import { AlertLimitListTableV2 } from '../limit/list-table-v2';
import { AlertLimitStreakLadder } from '../limit/streak-ladder';
import { AlertPriceRuleDialog } from '../alert-price-rule-dialog';
import { AlertLimitMainstreamBar } from '../limit/mainstream-bar';
import { AlertLimitNextDayMatrix } from '../limit/next-day-matrix';
import { useLimitFilters } from '../limit/hooks/use-limit-filters';
import { AlertLimitSealTimeHistogram } from '../limit/seal-time-histogram';
import {
  getStreakDays,
  marketValueBucket,
  resolvePctChgLimit,
} from '../limit/utils/limit-glossary';

// ----------------------------------------------------------------------

function formatYYYYMMDD(value: string | undefined | null): string {
  if (!value) return '—';
  if (/^\d{8}$/.test(value)) {
    return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  }
  return fDate(value, 'YYYY-MM-DD');
}

export function AlertLimitListView() {
  const { state, update, reset } = useLimitFilters();

  const [sourceItems, setItems] = useState<LimitListItem[]>([]);
  const [meta, setMeta] = useState<LimitListMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [summary, setSummary] = useState<LimitSummaryDay[] | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  const [nextDay, setNextDay] = useState<LimitNextDayResponse | null>(null);
  const [nextDayLoading, setNextDayLoading] = useState(false);
  const [nextDayError, setNextDayError] = useState('');

  const [drawerItem, setDrawerItem] = useState<LimitListItem | null>(null);
  const [alertDialogOpen, setAlertDialogOpen] = useState(false);
  const [alertTarget, setAlertTarget] = useState<StockSearchItem | null>(null);

  const tradeDateStr = state.tradeDate ? state.tradeDate.format('YYYYMMDD') : undefined;

  const listId = useRef(0);
  const summaryId = useRef(0);
  const nextDayId = useRef(0);
  const fetchList = useCallback(async () => {
    const id = ++listId.current;
    setLoading(true);
    setError('');
    setMeta(null);
    setDrawerItem(null);
    try {
      const result = await fetchLimitList({ trade_date: tradeDateStr });
      if (id !== listId.current) return;
      setItems(result.items);
      setMeta(result.meta ?? null);
    } catch (err) {
      if (id !== listId.current) return;
      setItems([]);
      setError(err instanceof Error ? err.message : '加载涨跌停数据失败');
    } finally {
      if (id === listId.current) setLoading(false);
    }
  }, [tradeDateStr]);

  const items = useMemo(
    () =>
      sourceItems.filter(
        (item) =>
          (state.limitType === 'ALL' || item.limitType === state.limitType) &&
          (!state.minStreak || getStreakDays(item) >= state.minStreak) &&
          (!state.industry || item.industry === state.industry) &&
          (!state.concept || item.concepts?.includes(state.concept)) &&
          (!state.mvBucket || marketValueBucket(item.floatMv) === state.mvBucket) &&
          (!state.pctChgLimit || resolvePctChgLimit(item) === state.pctChgLimit) &&
          (!state.sealPattern || item.sealPattern === state.sealPattern)
      ),
    [sourceItems, state]
  );
  const filtered =
    state.limitType !== 'ALL' ||
    Boolean(
      state.minStreak ||
        state.industry ||
        state.concept ||
        state.mvBucket ||
        state.pctChgLimit ||
        state.sealPattern
    );

  const fetchSummary = useCallback(async () => {
    const id = ++summaryId.current;
    setSummaryLoading(true);
    setSummaryError('');
    try {
      const result = await fetchLimitSummary({ trade_date: tradeDateStr, range: 5 });
      if (id === summaryId.current) setSummary(result);
    } catch (err) {
      if (id !== summaryId.current) return;
      setSummaryError(err instanceof Error ? err.message : '加载汇总失败');
      setSummary(null);
    } finally {
      if (id === summaryId.current) setSummaryLoading(false);
    }
  }, [tradeDateStr]);

  const fetchNextDay = useCallback(async () => {
    const id = ++nextDayId.current;
    setNextDayLoading(true);
    setNextDayError('');
    try {
      const result = await fetchLimitNextDayPerf({
        trade_date: tradeDateStr,
        limit_type: state.limitType === 'ALL' ? undefined : state.limitType,
        min_consecutive: typeof state.minStreak === 'number' ? state.minStreak : undefined,
      });
      if (id === nextDayId.current) setNextDay(result);
    } catch (err) {
      if (id !== nextDayId.current) return;
      setNextDayError(err instanceof Error ? err.message : '加载次日表现失败');
      setNextDay(null);
    } finally {
      if (id === nextDayId.current) setNextDayLoading(false);
    }
  }, [tradeDateStr, state.limitType, state.minStreak]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    if (state.tab === 'next-day') {
      fetchNextDay();
    }
  }, [state.tab, fetchNextDay]);

  // 行业 / 概念候选项（基于当前 items 聚合）
  const industries = useMemo(() => {
    const set = new Set<string>();
    sourceItems.forEach((it) => {
      if (it.industry) set.add(it.industry);
    });
    return Array.from(set).sort();
  }, [sourceItems]);

  const concepts = useMemo(() => {
    const set = new Set<string>();
    sourceItems.forEach((it) => {
      it.concepts?.forEach((c) => set.add(c));
    });
    return Array.from(set).sort();
  }, [sourceItems]);

  const handleSelect = (item: LimitListItem) => {
    setDrawerItem(item);
  };

  const handleCreateAlert = (item: LimitListItem) => {
    setAlertTarget(stockItemFromCode(item.tsCode));
    setAlertDialogOpen(true);
  };

  const handleScrollToLadder = () => {
    document
      .getElementById('limit-streak-ladder')
      ?.scrollIntoView({ behavior: preferredScrollBehavior(), block: 'start' });
  };

  const showHolidayNotice =
    meta?.actualDate && meta.requestedDate && meta.actualDate !== meta.requestedDate;

  return (
    <DashboardContent>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
        <Stack>
          <Typography component="h1" variant="h4">
            涨跌停明细
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary', mt: 0.5 }}>
            显示日期：{formatYYYYMMDD(meta?.actualDate ?? tradeDateStr ?? null)}
            {meta?.actualDate && !meta.requestedDate ? '（最近交易日）' : ''}
          </Typography>
        </Stack>
      </Stack>

      {showHolidayNotice ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          当前为非交易日，已自动切换至最近交易日 {formatYYYYMMDD(meta?.actualDate)}。
        </Alert>
      ) : null}

      <AlertLimitFilterBar
        state={state}
        onChange={update}
        onReset={reset}
        onRefresh={() => {
          fetchList();
          fetchSummary();
          if (state.tab === 'next-day') fetchNextDay();
        }}
        industries={industries}
        concepts={concepts}
      />

      {error ? (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" onClick={fetchList}>
              重试
            </Button>
          }
        >
          {error}
        </Alert>
      ) : null}

      {/* KPI 摘要 */}
      {state.tab === 'today' && !error && (loading || items.length > 0) && (
        <Stack sx={{ mb: 3 }}>
          {loading ? (
            <Skeleton variant="rectangular" height={88} sx={{ borderRadius: 1.5 }} />
          ) : (
            <AlertLimitTopSummary
              items={items}
              summary={summaryLoading || filtered ? null : summary}
              onMaxStreakClick={handleScrollToLadder}
            />
          )}
        </Stack>
      )}

      <Tabs
        value={state.tab}
        onChange={(_e, v: 'today' | 'next-day' | 'history') => update({ tab: v })}
        sx={{ mb: 2 }}
      >
        <Tab value="today" label="今日明细" />
        <Tab value="next-day" label="次日表现" />
        <Tab value="history" label="历史回溯" />
      </Tabs>

      {state.tab === 'today' && !error && !loading && !items.length && (
        <Alert
          severity="info"
          action={
            filtered ? (
              <Button color="inherit" onClick={reset}>
                重置筛选
              </Button>
            ) : undefined
          }
        >
          {meta?.actualDate || tradeDateStr
            ? formatYYYYMMDD(meta?.actualDate ?? tradeDateStr)
            : '最近交易日'}{' '}
          暂无{filtered ? '匹配筛选条件的' : ''}涨跌停记录
        </Alert>
      )}

      {state.tab === 'today' && !loading && !error && items.length > 0 ? (
        <Stack spacing={3}>
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 6 }}>
              <AlertLimitMainstreamBar
                items={items}
                onIndustryClick={(industry) => update({ industry })}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <AlertLimitSealTimeHistogram items={items} />
            </Grid>
          </Grid>

          <div id="limit-streak-ladder">
            <AlertLimitStreakLadder items={items} onSelect={handleSelect} />
          </div>

          <AlertLimitListTableV2
            items={items}
            onSelect={handleSelect}
            onCreateAlert={handleCreateAlert}
          />
        </Stack>
      ) : null}

      {state.tab === 'next-day' ? (
        <AlertLimitNextDayMatrix data={nextDay} loading={nextDayLoading} error={nextDayError} />
      ) : null}

      {state.tab === 'history' ? (
        <AlertLimitHistoryTab summary={summary} loading={summaryLoading} error={summaryError} />
      ) : null}

      <AlertLimitStockDrawer
        open={drawerItem != null}
        item={drawerItem}
        onClose={() => setDrawerItem(null)}
        onCreateAlert={handleCreateAlert}
      />

      <AlertPriceRuleDialog
        open={alertDialogOpen}
        rule={null}
        defaultStock={alertTarget}
        defaultRuleType="LIMIT_UP"
        onClose={() => setAlertDialogOpen(false)}
        onSaved={() => setAlertDialogOpen(false)}
      />
    </DashboardContent>
  );
}
