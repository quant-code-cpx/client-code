import type { ChangeEvent } from 'react';
import type { WalkForwardRunSummary } from 'src/api/backtest';

import { useSearchParams } from 'react-router';
import { useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import TablePagination from '@mui/material/TablePagination';

import { useRouter } from 'src/routes/hooks';

import { parseListPage, parseListOption, parseListPageSize } from 'src/utils/list-params';

import { DashboardContent } from 'src/layouts/dashboard';
import { listWalkForwardRuns, deleteWalkForwardRun } from 'src/api/backtest';

import { Iconify } from 'src/components/iconify';

import { useRunPage } from '../hooks/use-run-page';
import { WalkForwardListTable } from '../walk-forward-list-table';
import { WalkForwardListSummary } from '../walk-forward-list-summary';
import { SORT_OPTIONS, WalkForwardListToolbar } from '../walk-forward-list-toolbar';
import {
  RUN_STATUS_OPTIONS,
  RUN_LIST_PAGE_SIZES,
  RUN_STRATEGY_OPTIONS,
  BACKTEST_PAGINATION_LABELS,
} from '../constants';

import type { WalkForwardListFilter } from '../walk-forward-list-toolbar';

// ----------------------------------------------------------------------

const DEFAULT_FILTER: WalkForwardListFilter = {
  q: '',
  statuses: [],
  strategyTypes: [],
  sortBy: 'createdAt',
  sortDir: 'desc',
};

function parseCsv(value: string | null, options: { value: string }[]) {
  const allowed = new Set(options.map((option) => option.value));
  return [
    ...new Set(
      value
        ?.split(',')
        .map((v) => v.trim())
        .filter((v) => v && allowed.has(v))
    ),
  ];
}

function hasActiveRun(rows: WalkForwardRunSummary[]) {
  return rows.some(
    (row) =>
      row.status === 'RUNNING' || row.status === 'QUEUED' || row.status === 'CANCEL_REQUESTED'
  );
}

export function WalkForwardListView() {
  const router = useRouter();
  const [searchParams, setSearchParams] = useSearchParams();

  const [deleteError, setDeleteError] = useState('');

  const filter = useMemo<WalkForwardListFilter>(
    () => ({
      q: searchParams.get('q')?.trim() ?? DEFAULT_FILTER.q,
      statuses: parseCsv(searchParams.get('statuses'), RUN_STATUS_OPTIONS),
      strategyTypes: parseCsv(searchParams.get('strategyTypes'), RUN_STRATEGY_OPTIONS),
      sortBy: parseListOption(
        searchParams.get('sortBy'),
        SORT_OPTIONS.map((item) => item.value),
        DEFAULT_FILTER.sortBy
      ),
      sortDir: parseListOption(searchParams.get('sortDir'), ['asc', 'desc'], 'desc'),
    }),
    [searchParams]
  );
  const page =
    parseListPage(searchParams.get('page'), 1, Math.floor(Number.MAX_SAFE_INTEGER / 100)) - 1;
  const pageSize = parseListPageSize(searchParams.get('pageSize'), RUN_LIST_PAGE_SIZES, 20);

  const updateSearch = useCallback(
    (patch: Partial<WalkForwardListFilter> & { page?: number; pageSize?: number }) => {
      const nextFilter = { ...filter, ...patch };
      const next = new URLSearchParams();
      if (nextFilter.q.trim()) next.set('q', nextFilter.q.trim());
      if (nextFilter.statuses.length > 0) next.set('statuses', nextFilter.statuses.join(','));
      if (nextFilter.strategyTypes.length > 0) {
        next.set('strategyTypes', nextFilter.strategyTypes.join(','));
      }
      if (nextFilter.sortBy !== DEFAULT_FILTER.sortBy) next.set('sortBy', nextFilter.sortBy);
      if (nextFilter.sortDir !== DEFAULT_FILTER.sortDir) next.set('sortDir', nextFilter.sortDir);
      next.set('page', String((patch.page ?? 0) + 1));
      next.set('pageSize', String(patch.pageSize ?? pageSize));
      setSearchParams(next, { replace: true });
    },
    [filter, pageSize, setSearchParams]
  );

  const load = useCallback(
    (signal: AbortSignal) =>
      listWalkForwardRuns(
        {
          ...filter,
          q: filter.q || undefined,
          page: page + 1,
          pageSize,
        },
        signal
      ),
    [filter, page, pageSize]
  );
  const setPage = useCallback((next: number) => updateSearch({ page: next }), [updateSearch]);
  const setFilter = useCallback(
    (patch: Partial<WalkForwardListFilter>) => updateSearch({ ...patch, page: 0 }),
    [updateSearch]
  );
  const { result, displayPage, loading, error, refresh } = useRunPage(load, {
    page,
    pageSize,
    onPageChange: setPage,
    errorMessage: '加载 Walk-Forward 列表失败',
  });
  const rows = result?.items ?? [];
  const total = result?.total ?? 0;
  const active = hasActiveRun(rows);
  useEffect(() => {
    if (!active || loading) return undefined;
    const timer = window.setInterval(refresh, 10000);
    return () => window.clearInterval(timer);
  }, [active, loading, refresh]);

  const handlePageChange = (_: unknown, newPage: number) => {
    updateSearch({ page: newPage, pageSize });
  };

  const handleRowsPerPageChange = (event: ChangeEvent<HTMLInputElement>) => {
    updateSearch({ page: 0, pageSize: Number(event.target.value) });
  };

  const handleReset = () => {
    setSearchParams(new URLSearchParams({ page: '1', pageSize: String(pageSize) }), {
      replace: true,
    });
  };

  const handleDelete = async (row: WalkForwardRunSummary) => {
    if (!window.confirm(`确认删除任务 ${row.name ?? row.wfRunId.slice(0, 8)}？`)) return;
    setDeleteError('');
    try {
      await deleteWalkForwardRun(row.wfRunId);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : '删除任务失败，请重试');
    }
  };

  return (
    <DashboardContent>
      <Box sx={{ mb: 4, display: 'flex', alignItems: 'flex-start', gap: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography component="h1" variant="h4">
            Walk-Forward 验证
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
            通过滚动训练-测试窗口检验策略的样本外可重复性
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<Iconify icon="solar:add-circle-bold" width={20} />}
          onClick={() => router.push('/backtest/walk-forward/create')}
        >
          新建 WF 任务
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} action={<Button onClick={refresh}>重试</Button>}>
          {error}
        </Alert>
      )}

      {deleteError && (
        <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setDeleteError('')}>
          {deleteError}
        </Alert>
      )}

      <WalkForwardListSummary
        rows={rows}
        total={total}
        aggregates={result?.aggregates}
        loading={loading && !result}
      />

      <Card>
        <WalkForwardListToolbar
          filter={filter}
          onChange={setFilter}
          onReset={handleReset}
          onRefresh={refresh}
        />
        <WalkForwardListTable rows={rows} loading={loading && !result} onDelete={handleDelete} />
        <TablePagination
          {...BACKTEST_PAGINATION_LABELS}
          component="div"
          count={total}
          page={displayPage}
          rowsPerPage={pageSize}
          rowsPerPageOptions={RUN_LIST_PAGE_SIZES}
          onPageChange={handlePageChange}
          onRowsPerPageChange={handleRowsPerPageChange}
        />
      </Card>
    </DashboardContent>
  );
}
