import type { Strategy } from 'src/api/strategy';

import { useRef, useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Snackbar from '@mui/material/Snackbar';
import Pagination from '@mui/material/Pagination';
import Typography from '@mui/material/Typography';

import { useRouter } from 'src/routes/hooks';

import { listSignalActivations } from 'src/api/signal';
import { DashboardContent } from 'src/layouts/dashboard';
import { cloneStrategy, createStrategy, deleteStrategy, listStrategies } from 'src/api/strategy';

import { Iconify } from 'src/components/iconify';
import { PageHeader } from 'src/components/page-header';

import { StrategyCard } from '../strategy-card';
import { StrategyTable } from '../components/strategy-table';
import { StrategyCloneDialog } from '../strategy-clone-dialog';
import { StrategyListToolbar } from '../strategy-list-toolbar';
import { StrategyCreateDialog } from '../strategy-create-dialog';
import { StrategyDeleteDialog } from '../strategy-delete-dialog';
import { StrategySummaryBar } from '../components/strategy-summary-bar';
import { useStrategyListFilters } from '../hooks/use-strategy-list-filters';

// ----------------------------------------------------------------------

const PAGE_SIZE = 12;

export function StrategyListView() {
  const router = useRouter();
  const { filter, setFilter, resetFilter, isFiltered } = useStrategyListFilters();

  const [items, setItems] = useState<Strategy[]>([]);
  const [activeIds, setActiveIds] = useState<Set<string> | null>(null);
  const [signalError, setSignalError] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const listRequestIdRef = useRef(0);

  // Dialog states
  const [createOpen, setCreateOpen] = useState(false);
  const [cloneTarget, setCloneTarget] = useState<Strategy | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Strategy | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Menu state
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [menuStrategyId, setMenuStrategyId] = useState<string | null>(null);

  const allTags = Array.from(new Set(items.flatMap((s) => s.tags)));
  const tagsKey = JSON.stringify(filter.tags);
  const requestFilter = useMemo(
    () => ({
      strategyType: filter.strategyType || undefined,
      tags: tagsKey === '[]' ? undefined : (JSON.parse(tagsKey) as string[]),
      keyword: filter.keyword || undefined,
    }),
    [filter.keyword, filter.strategyType, tagsKey]
  );

  const handleFilterChange = useCallback(
    (patch: Parameters<typeof setFilter>[0]) => {
      if (Object.keys(patch).some((key) => key !== 'view')) setPage(1);
      setFilter(patch);
    },
    [setFilter]
  );
  const handleResetFilter = useCallback(() => {
    setPage(1);
    resetFilter();
  }, [resetFilter]);

  useEffect(() => {
    let active = true;
    setSignalError(false);
    setActiveIds(null);
    listSignalActivations()
      .then((rows) => {
        if (active)
          setActiveIds(new Set(rows.filter((row) => row.isActive).map((row) => row.strategyId)));
      })
      .catch(() => {
        if (active) setSignalError(true);
      });
    return () => {
      active = false;
    };
  }, [refreshVersion]);

  // 每位用户最多 50 个策略。先获取完整匹配集，再按收益、激活状态和表格排序分页。
  useEffect(() => {
    const requestId = ++listRequestIdRef.current;
    setLoading(true);
    setError('');
    setPage(1);
    void listStrategies({ ...requestFilter, page: 1, pageSize: 100 })
      .then((res) => {
        if (listRequestIdRef.current !== requestId) return;
        if (res.total > res.strategies.length) throw new Error('策略未完整加载，请缩小筛选范围');
        setItems(res.strategies);
      })
      .catch((err: unknown) => {
        if (listRequestIdRef.current !== requestId) return;
        setItems([]);
        setError(err instanceof Error ? err.message : '获取策略列表失败');
      })
      .finally(() => {
        if (listRequestIdRef.current === requestId) setLoading(false);
      });
    return () => {
      listRequestIdRef.current += 1;
    };
  }, [refreshVersion, requestFilter]);

  const strategies = items
    .map((item) => ({ ...item, hasActiveSignal: activeIds?.has(item.id) }))
    .filter(
      ({ lastRunSummary: run, hasActiveSignal }) =>
        (!filter.hasActiveSignal || hasActiveSignal) &&
        (!filter.minTotalReturn ||
          (run?.totalReturn != null && run.totalReturn >= Number(filter.minTotalReturn) / 100)) &&
        (!filter.minSharpeRatio ||
          (run?.sharpeRatio != null && run.sharpeRatio >= Number(filter.minSharpeRatio)))
    );
  const refreshFirstPage = useCallback(() => {
    setPage(1);
    setRefreshVersion((version) => version + 1);
  }, []);

  // ── Handlers ───────────────────────────────────────────────────────

  const handleView = (id: string) => {
    router.push(`/strategy/${id}`);
  };

  const handleRun = (strategy: Strategy) => {
    router.push(`/strategy/${strategy.id}`);
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, id: string) => {
    setMenuAnchorEl(event.currentTarget);
    setMenuStrategyId(id);
  };

  const handleMenuClose = () => {
    setMenuAnchorEl(null);
    setMenuStrategyId(null);
  };

  const handleEdit = (strategy: Strategy) => {
    router.push(`/strategy/${strategy.id}`);
  };

  const handleCreate = async (data: Parameters<typeof createStrategy>[0]) => {
    setSubmitting(true);
    try {
      await createStrategy(data);
      setCreateOpen(false);
      setSuccessMsg('策略创建成功');
      refreshFirstPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClone = async (name: string) => {
    if (!cloneTarget) return;
    setSubmitting(true);
    try {
      const newStrategy = await cloneStrategy({ id: cloneTarget.id, name });
      setCloneTarget(null);
      setSuccessMsg('策略克隆成功');
      router.push(`/strategy/${newStrategy.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '克隆失败');
      setCloneTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await deleteStrategy({ id: deleteTarget.id });
      setDeleteTarget(null);
      setSuccessMsg('策略已删除');
      refreshFirstPage();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
      setDeleteTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const totalPages = Math.ceil(strategies.length / PAGE_SIZE);

  // ── Render ──────────────────────────────────────────────────────────

  return (
    <DashboardContent>
      {/* Page header */}
      <PageHeader
        title="我的策略"
        sx={{ mb: 3 }}
        action={
          <Button
            variant="contained"
            startIcon={<Iconify icon="eva:plus-fill" />}
            onClick={() => setCreateOpen(true)}
          >
            新建策略
          </Button>
        }
      />

      {/* Summary bar */}
      <StrategySummaryBar key={refreshVersion} activeStrategyCount={activeIds?.size ?? null} />
      {signalError && (
        <Alert
          severity="warning"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" onClick={refreshFirstPage}>
              重试
            </Button>
          }
        >
          信号激活状态暂时不可用
        </Alert>
      )}

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          action={
            <Button color="inherit" onClick={refreshFirstPage}>
              刷新列表
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      {/* Filter toolbar */}
      <StrategyListToolbar
        filter={filter}
        allTags={allTags}
        isFiltered={isFiltered}
        onFilterChange={handleFilterChange}
        onReset={handleResetFilter}
      />

      {/* Strategy content — card or table */}
      {filter.hasActiveSignal && activeIds === null ? (
        signalError ? null : (
          <Skeleton variant="rounded" height={300} />
        )
      ) : filter.view === 'table' ? (
        /* Table view */
        loading ? (
          <Skeleton variant="rounded" height={300} sx={{ mt: 1 }} />
        ) : strategies.length === 0 ? (
          <EmptyState isFiltered={isFiltered} onReset={handleResetFilter} />
        ) : (
          <StrategyTable
            strategies={strategies}
            page={page}
            pageSize={PAGE_SIZE}
            resetPage={() => setPage(1)}
            onView={handleView}
            onClone={(s) => setCloneTarget(s)}
            onDelete={(s) => setDeleteTarget(s)}
          />
        )
      ) : /* Card view */
      loading ? (
        <Grid container spacing={2.5} sx={{ mt: 0.5 }}>
          {Array.from({ length: PAGE_SIZE }).map((_, i) => (
            <Grid key={i} size={{ xs: 12, sm: 6, md: 4 }}>
              <Skeleton variant="rounded" height={200} />
            </Grid>
          ))}
        </Grid>
      ) : strategies.length === 0 ? (
        <EmptyState isFiltered={isFiltered} onReset={handleResetFilter} />
      ) : (
        <Grid container spacing={2.5} sx={{ mt: 0.5 }}>
          {strategies.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((strategy) => (
            <Grid key={strategy.id} size={{ xs: 12, sm: 6, md: 4 }}>
              <StrategyCard
                strategy={strategy}
                onView={handleView}
                onRun={handleRun}
                onEdit={handleEdit}
                onClone={(s) => setCloneTarget(s)}
                onDelete={(s) => setDeleteTarget(s)}
                menuAnchorEl={menuAnchorEl}
                menuStrategyId={menuStrategyId}
                onMenuOpen={handleMenuOpen}
                onMenuClose={handleMenuClose}
              />
            </Grid>
          ))}
        </Grid>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
          <Pagination
            count={totalPages}
            page={page}
            onChange={(_, nextPage) => {
              if (nextPage === page) return;
              setPage(nextPage);
            }}
            color="primary"
          />
        </Box>
      )}

      {/* ── Dialogs ─────────────────────────────────────────────────── */}
      <StrategyCreateDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onConfirm={handleCreate}
        submitting={submitting}
      />

      <StrategyCloneDialog
        open={Boolean(cloneTarget)}
        strategy={cloneTarget}
        onClose={() => setCloneTarget(null)}
        onConfirm={handleClone}
        submitting={submitting}
      />

      <StrategyDeleteDialog
        open={Boolean(deleteTarget)}
        strategy={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        submitting={submitting}
      />

      {/* Success snackbar */}
      <Snackbar
        open={Boolean(successMsg)}
        autoHideDuration={3000}
        onClose={() => setSuccessMsg('')}
        message={successMsg}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </DashboardContent>
  );
}

// ----------------------------------------------------------------------

function EmptyState({ isFiltered, onReset }: { isFiltered: boolean; onReset: () => void }) {
  return (
    <Box sx={{ py: 12, textAlign: 'center', color: 'text.secondary' }}>
      <Iconify icon="solar:document-text-bold" width={48} sx={{ mb: 2, opacity: 0.3 }} />
      <Typography variant="h6" sx={{ mb: 1 }}>
        {isFiltered ? '没有匹配的策略' : '还没有策略，点击右上角创建第一个'}
      </Typography>
      {isFiltered && (
        <Button variant="outlined" size="small" onClick={onReset}>
          清除筛选
        </Button>
      )}
    </Box>
  );
}
