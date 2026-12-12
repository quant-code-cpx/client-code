import type { AlertColor } from '@mui/material/Alert';
import type {
  Watchlist,
  WatchlistStock,
  WatchlistSummary,
  WatchlistOverviewItem,
  WatchlistOverviewResponse,
} from 'src/api/watchlist';

import { useRef, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';

import { RouterLink } from 'src/routes/components';

import { useWatchlistStocks } from 'src/hooks/use-watchlist-stocks';

import { useAuth } from 'src/auth';
import { DashboardContent } from 'src/layouts/dashboard';
import { deleteWatchlist, getWatchlistSummary, getWatchlistOverview } from 'src/api/watchlist';

import { Iconify } from 'src/components/iconify';
import { PageHeader } from 'src/components/page-header';
import { ConfirmDialog } from 'src/components/confirm-dialog';

import { WatchlistHealthBar } from '../watchlist-health-bar';
import { WatchlistEditDialog } from '../watchlist-edit-dialog';
import { WatchlistDetailPanel } from '../watchlist-detail-panel';
import { WatchlistCreateDialog } from '../watchlist-create-dialog';
import { WatchlistOverviewCards } from '../watchlist-overview-cards';
import { WatchlistAddStockDialog } from '../watchlist-add-stock-dialog';

import type { StatusFilter } from '../watchlist-detail-panel';

// ----------------------------------------------------------------------

type FeedbackState = {
  open: boolean;
  severity: AlertColor;
  message: string;
};

const INITIAL_FEEDBACK: FeedbackState = { open: false, severity: 'info', message: '' };

/**
 * 兼容后端两种 overview 响应：
 *   1. `{ watchlists: WatchlistOverviewItem[] }`（推荐契约）
 *   2. `WatchlistOverviewItem[]`（旧版直接数组）
 */
function normalizeOverview(
  raw: WatchlistOverviewResponse | WatchlistOverviewItem[] | null | undefined
): WatchlistOverviewItem[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (!Array.isArray(raw.watchlists)) return [];
  return raw.watchlists.map(({ stockCount, ...item }) =>
    stockCount == null ? item : { ...item, _count: { stocks: stockCount } }
  );
}

export function WatchlistView() {
  const { userProfile } = useAuth();
  const watchlistLimit = userProfile?.watchlistLimit ?? null;

  const [watchlists, setWatchlists] = useState<WatchlistOverviewItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const {
    stocks: selectedStocks,
    loading: selectedStocksLoading,
    error: stocksError,
    reload: reloadStocks,
    updateStocks: setStocks,
  } = useWatchlistStocks(selectedId);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogWatchlist, setEditDialogWatchlist] = useState<WatchlistOverviewItem | null>(
    null
  );
  const [addStockDialogOpen, setAddStockDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WatchlistOverviewItem | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const [feedback, setFeedback] = useState<FeedbackState>(INITIAL_FEEDBACK);
  const overviewRequestIdRef = useRef(0);
  const summaryRequestIdRef = useRef(0);
  const summaryVersions = useRef(new Map<number, number>());

  const notify = useCallback((severity: AlertColor, message: string) => {
    setFeedback({ open: true, severity, message });
  }, []);

  const closeFeedback = useCallback(() => {
    setFeedback((prev) => ({ ...prev, open: false }));
  }, []);

  const enrichSummariesIfNeeded = useCallback(async (items: WatchlistOverviewItem[]) => {
    const requestId = summaryRequestIdRef.current + 1;
    summaryRequestIdRef.current = requestId;
    const missing = items.filter((w) => !w.summary);
    if (missing.length === 0) {
      setSummaryLoading(false);
      return;
    }
    setSummaryLoading(true);
    try {
      const results = await Promise.allSettled(
        missing.map((w) => getWatchlistSummary(w.id).then((summary) => ({ id: w.id, summary })))
      );
      const map = new Map<number, WatchlistSummary>();
      results.forEach((r) => {
        if (r.status === 'fulfilled') map.set(r.value.id, r.value.summary);
      });
      if (summaryRequestIdRef.current === requestId && map.size > 0) {
        setWatchlists((prev) =>
          prev.map((w) => (map.has(w.id) ? { ...w, summary: map.get(w.id)! } : w))
        );
      }
    } finally {
      if (summaryRequestIdRef.current === requestId) setSummaryLoading(false);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    const requestId = overviewRequestIdRef.current + 1;
    overviewRequestIdRef.current = requestId;
    setLoading(true);
    setError('');
    try {
      const raw = await getWatchlistOverview();
      if (overviewRequestIdRef.current !== requestId) return;
      const data = normalizeOverview(raw);
      setWatchlists(data);
      setSelectedId((prev) => {
        if (prev !== null && data.some((w) => w.id === prev)) return prev;
        if (data.length === 0) return null;
        const defaultWl = data.find((w) => w.isDefault) ?? data[0];
        return defaultWl.id;
      });
      // 若 overview 未返回 summary，前端并发 summary 接口降级填充
      void enrichSummariesIfNeeded(data);
    } catch (err) {
      if (overviewRequestIdRef.current !== requestId) return;
      setError(err instanceof Error ? err.message : '获取自选组失败');
    } finally {
      if (overviewRequestIdRef.current === requestId) setLoading(false);
    }
  }, [enrichSummariesIfNeeded]);

  useEffect(() => {
    if (stocksError) notify('error', stocksError);
  }, [stocksError, notify]);

  useEffect(() => {
    void loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // 切组重置 status filter
    setStatusFilter('all');
  }, [selectedId]);

  useEffect(
    () => () => {
      overviewRequestIdRef.current += 1;
      summaryRequestIdRef.current += 1;
    },
    []
  );

  const selectedWatchlist = watchlists.find((w) => w.id === selectedId) ?? null;

  const handleCreateSuccess = (watchlist: Watchlist) => {
    const newItem: WatchlistOverviewItem = { ...watchlist, summary: null };
    setWatchlists((prev) => [
      ...prev.map((w) => (watchlist.isDefault ? { ...w, isDefault: false } : w)),
      newItem,
    ]);
    setSelectedId(watchlist.id);
    notify('success', `已创建自选组「${watchlist.name}」`);
  };

  const handleEditSuccess = (updated: Watchlist) => {
    setWatchlists((prev) =>
      prev.map((w) =>
        w.id === updated.id
          ? { ...w, ...updated }
          : updated.isDefault
            ? { ...w, isDefault: false }
            : w
      )
    );
    notify('success', '自选组已更新');
  };

  const handleRequestDelete = (watchlist: WatchlistOverviewItem) => {
    setDeleteTarget(watchlist);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteSubmitting(true);
    try {
      await deleteWatchlist(deleteTarget.id);
      const removedId = deleteTarget.id;
      setWatchlists((prev) => prev.filter((w) => w.id !== removedId));
      if (selectedId === removedId) {
        setSelectedId(null);
      }
      notify('success', `已删除自选组「${deleteTarget.name}」`);
      setDeleteTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : '删除失败');
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const handleUpdateStock = (updated: WatchlistStock) => {
    setStocks((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)));
  };

  const refreshGroupSummary = (id: number, delta: number) => {
    const version = (summaryVersions.current.get(id) ?? 0) + 1;
    summaryVersions.current.set(id, version);
    setWatchlists((prev) =>
      prev.map((w) =>
        w.id === id
          ? {
              ...w,
              summary: null,
              _count: {
                stocks: Math.max(0, (w._count?.stocks ?? w.summary?.stockCount ?? 0) + delta),
              },
            }
          : w
      )
    );
    void getWatchlistSummary(id)
      .then((summary) => {
        if (summaryVersions.current.get(id) !== version) return;
        setWatchlists((prev) =>
          prev.map((w) =>
            w.id === id ? { ...w, summary, _count: { stocks: summary.stockCount } } : w
          )
        );
      })
      .catch(() => {
        if (summaryVersions.current.get(id) === version)
          notify('warning', '分组摘要更新失败，请刷新后重试。');
      });
  };

  const handleBatchRemoveStocks = (stockIds: number[]) => {
    setStocks((prev) => prev.filter((s) => !stockIds.includes(s.id)));
    if (selectedId !== null) refreshGroupSummary(selectedId, -stockIds.length);
  };

  const handleReorderStocks = (reordered: WatchlistStock[], expected: WatchlistStock[]) => {
    // 每次切组、刷新、编辑和排序都生成新数组。只有同一组同一版本才允许写入或回滚。
    setStocks((current) => (current === expected ? reordered : current));
  };

  const handleAddStockSuccess = () => {
    setAddStockDialogOpen(false);
    if (selectedId !== null) {
      reloadStocks();
      refreshGroupSummary(selectedId, 1);
    }
    notify('success', '股票已加入自选组');
  };

  const limitReached =
    watchlistLimit !== null && watchlistLimit > 0 && watchlists.length >= watchlistLimit;

  return (
    <DashboardContent>
      <PageHeader
        title="自选股管理"
        sx={{ mb: 3 }}
        action={
          <Button
            variant="contained"
            startIcon={<Iconify icon="solar:add-circle-bold" width={18} />}
            onClick={() => setCreateDialogOpen(true)}
            disabled={limitReached}
          >
            {limitReached ? '已达自选组上限' : '新建自选组'}
          </Button>
        }
      />

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {!loading && watchlists.length > 0 && (
        <WatchlistHealthBar
          watchlists={watchlists}
          selectedWatchlist={selectedWatchlist}
          stocks={selectedStocks}
          groupLimit={watchlistLimit}
          onClickTargetHit={() => setStatusFilter('hit')}
          onClickQuoteMissing={() => setStatusFilter('missing')}
          onClickQuoteStale={() => setStatusFilter('stale')}
        />
      )}

      {loading ? (
        <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              variant="rectangular"
              width={200}
              height={110}
              sx={{ borderRadius: 2 }}
            />
          ))}
        </Box>
      ) : (
        watchlists.length > 0 && (
          <Box sx={{ mb: 3 }}>
            <WatchlistOverviewCards
              watchlists={watchlists}
              selectedId={selectedId}
              summaryLoading={summaryLoading}
              onSelect={setSelectedId}
              onEdit={(wl) => setEditDialogWatchlist(wl)}
              onDelete={handleRequestDelete}
              onCreate={() => setCreateDialogOpen(true)}
            />
          </Box>
        )
      )}

      {!loading && watchlists.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 10 }}>
          <Iconify icon="solar:star-bold" width={48} sx={{ color: 'text.disabled', mb: 2 }} />
          <Typography variant="h6" sx={{ color: 'text.secondary', mb: 1 }}>
            还没有自选组
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.disabled', mb: 3 }}>
            创建自选组，开始管理你关注的股票
          </Typography>
          <Button
            variant="contained"
            startIcon={<Iconify icon="solar:add-circle-bold" width={18} />}
            onClick={() => setCreateDialogOpen(true)}
          >
            新建自选组
          </Button>
        </Box>
      )}

      {selectedWatchlist && (
        <WatchlistDetailPanel
          key={selectedWatchlist.id}
          watchlist={selectedWatchlist}
          stocks={selectedStocks}
          stocksLoading={selectedStocksLoading}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          onAddStock={() => setAddStockDialogOpen(true)}
          onUpdateStock={handleUpdateStock}
          onRemoveStock={(id) => handleBatchRemoveStocks([id])}
          onBatchRemoveStocks={handleBatchRemoveStocks}
          onReorderStocks={handleReorderStocks}
          onNotify={notify}
        />
      )}

      <WatchlistCreateDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        onSuccess={(wl) => {
          setCreateDialogOpen(false);
          handleCreateSuccess(wl);
        }}
      />

      <WatchlistEditDialog
        open={editDialogWatchlist !== null}
        watchlist={editDialogWatchlist}
        onClose={() => setEditDialogWatchlist(null)}
        onSuccess={(updated) => {
          setEditDialogWatchlist(null);
          handleEditSuccess(updated);
        }}
      />

      {selectedId !== null && (
        <WatchlistAddStockDialog
          open={addStockDialogOpen}
          watchlistId={selectedId}
          onClose={() => setAddStockDialogOpen(false)}
          onSuccess={handleAddStockSuccess}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除自选组"
        content={
          deleteTarget && (
            <>
              <Typography variant="body2">
                确认删除自选组「{deleteTarget.name}」？组内股票将一并移除
                {(deleteTarget._count?.stocks ?? deleteTarget.summary?.stockCount) != null
                  ? `（共 ${deleteTarget._count?.stocks ?? deleteTarget.summary?.stockCount} 只）`
                  : ''}
                ，不影响股票基础数据。
              </Typography>
              <Alert severity="warning" sx={{ mt: 1.5 }}>
                仅绑定此组的价格预警（包括启用和暂停的预警）也会一并删除，无法恢复。
              </Alert>
              <Button
                component={RouterLink}
                href="/alert/price-rules"
                size="small"
                disabled={deleteSubmitting}
                sx={{ mt: 1 }}
              >
                查看价格预警
              </Button>
            </>
          )
        }
        onClose={() => (deleteSubmitting ? undefined : setDeleteTarget(null))}
        onConfirm={handleConfirmDelete}
        submitting={deleteSubmitting}
        confirmColor="error"
        confirmLabel="删除"
      />

      <Snackbar
        open={feedback.open}
        autoHideDuration={3000}
        onClose={closeFeedback}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={closeFeedback}
          severity={feedback.severity}
          variant="filled"
          sx={{ width: '100%' }}
        >
          {feedback.message}
        </Alert>
      </Snackbar>
    </DashboardContent>
  );
}
