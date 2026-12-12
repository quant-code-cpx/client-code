import type { Strategy } from 'src/api/strategy';

import { useParams } from 'react-router';
import { useState, useCallback } from 'react';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';

import { useRouter } from 'src/routes/hooks';

import { useListRequest } from 'src/hooks/use-list-request';

import { DashboardContent } from 'src/layouts/dashboard';
import { cloneStrategy, deleteStrategy, getStrategyDetail } from 'src/api/strategy';

import { StrategyInfoCard } from '../strategy-info-card';
import { StrategyConfigCard } from '../strategy-config-card';
import { StrategySignalCard } from '../strategy-signal-card';
import { StrategyCloneDialog } from '../strategy-clone-dialog';
import { StrategyVersionCard } from '../strategy-version-card';
import { StrategyDeleteDialog } from '../strategy-delete-dialog';
import { StrategyDetailHeader } from '../strategy-detail-header';
import { StrategyQuickRunPanel } from '../strategy-quick-run-panel';
import { StrategyRunHistoryCard } from '../strategy-run-history-card';
import { StrategyBannerArea } from '../components/strategy-banner-area';
import { StrategyDetailProvider } from '../contexts/strategy-detail-context';
import { StrategyBacktestDefaultsCard } from '../strategy-backtest-defaults-card';
import { StrategyPerformanceCard } from '../components/strategy-performance-card';

// ----------------------------------------------------------------------

export function StrategyDetailView() {
  const { id } = useParams<{ id: string }>();
  return <StrategyDetail key={id} id={id} />;
}

function StrategyDetail({ id }: { id?: string }) {
  const router = useRouter();

  const load = useCallback(
    (signal: AbortSignal) => (id ? getStrategyDetail({ id }, signal) : Promise.resolve(null)),
    [id]
  );
  const {
    data: strategy,
    error,
    loading,
    reload,
    patchData,
  } = useListRequest(load, {
    errorMessage: '获取策略详情失败',
    enabled: !!id,
  });
  const setStrategy = useCallback(
    (updated: Strategy) => {
      if (updated.id === id) patchData(() => updated);
    },
    [id, patchData]
  );
  const [actionError, setActionError] = useState('');

  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleCloneConfirm = async (name: string) => {
    if (!strategy) return;
    setCloning(true);
    try {
      const newStrategy = await cloneStrategy({ id: strategy.id, name });
      setCloneOpen(false);
      router.push(`/strategy/${newStrategy.id}`);
    } catch (err) {
      setCloneOpen(false);
      setActionError(err instanceof Error ? err.message : '克隆失败');
    } finally {
      setCloning(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!strategy) return;
    setDeleting(true);
    try {
      await deleteStrategy({ id: strategy.id });
      setDeleteOpen(false);
      router.push('/strategy');
    } catch (err) {
      setDeleteOpen(false);
      setActionError(err instanceof Error ? err.message : '删除失败');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardContent>
      {/* Header skeleton */}
      {loading && (
        <Box sx={{ mb: 3 }}>
          <Skeleton width={120} height={28} sx={{ mb: 2 }} />
          <Skeleton width={300} height={40} sx={{ mb: 1 }} />
          <Skeleton width={200} height={24} />
        </Box>
      )}

      {actionError && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setActionError('')}>
          {actionError}
        </Alert>
      )}
      {!loading && (error || !strategy) && (
        <Box sx={{ maxWidth: 600, mx: 'auto', py: 8, textAlign: 'center' }}>
          <Typography component="h1" variant="h4" sx={{ mb: 2 }}>
            {error ? '策略详情加载失败' : '策略不存在或已被删除'}
          </Typography>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <Button variant="outlined" onClick={() => router.push('/strategy')}>
            返回策略列表
          </Button>
          {id && (
            <Button variant="contained" sx={{ ml: 1 }} onClick={reload}>
              重试
            </Button>
          )}
        </Box>
      )}

      {/* Content */}
      {!loading && !error && strategy && (
        <StrategyDetailProvider strategy={strategy} onRefresh={reload}>
          <>
            <StrategyDetailHeader
              strategy={strategy}
              onClone={() => setCloneOpen(true)}
              onDelete={() => setDeleteOpen(true)}
            />

            <Box sx={{ mt: 3 }}>
              {/* Running / dirty banners */}
              <StrategyBannerArea />

              <Grid container spacing={3}>
                {/* Left column */}
                <Grid size={{ xs: 12, md: 7 }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <StrategyInfoCard strategy={strategy} onUpdate={setStrategy} />
                    <StrategyConfigCard strategy={strategy} onUpdate={setStrategy} />
                    <StrategyBacktestDefaultsCard strategy={strategy} onUpdate={setStrategy} />
                  </Box>
                </Grid>

                {/* Right column */}
                <Grid size={{ xs: 12, md: 5 }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <StrategyPerformanceCard strategy={strategy} />
                    <StrategySignalCard strategyId={strategy.id} strategyName={strategy.name} />
                    <StrategyQuickRunPanel strategy={strategy} />
                    <StrategyRunHistoryCard strategy={strategy} />
                    <StrategyVersionCard strategyId={strategy.id} />
                  </Box>
                </Grid>
              </Grid>
            </Box>

            {/* Dialogs */}
            <StrategyCloneDialog
              open={cloneOpen}
              strategy={strategy}
              onClose={() => setCloneOpen(false)}
              onConfirm={handleCloneConfirm}
              submitting={cloning}
            />
            <StrategyDeleteDialog
              open={deleteOpen}
              strategy={strategy}
              onClose={() => setDeleteOpen(false)}
              onConfirm={handleDeleteConfirm}
              submitting={deleting}
            />
          </>
        </StrategyDetailProvider>
      )}
    </DashboardContent>
  );
}
