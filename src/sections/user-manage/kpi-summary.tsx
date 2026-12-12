import type { IconifyName } from 'src/components/iconify';
import type { UserStatusFilter } from 'src/api/user-manage';

import { useState, useEffect } from 'react';
import { varAlpha } from 'minimal-shared/utils';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';

import { userManageApi } from 'src/api/user-manage';

import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------

type UserStats = Awaited<ReturnType<typeof userManageApi.stats>>;

type KpiSummaryProps = {
  onApplyStatus: (status: UserStatusFilter | '') => void;
  refreshKey?: number;
};

type KpiItem = {
  key: keyof UserStats;
  label: string;
  icon: IconifyName;
  color: 'primary' | 'success' | 'warning' | 'error' | 'info';
  status?: UserStatusFilter | '';
};

const KPI_ITEMS: KpiItem[] = [
  {
    key: 'total',
    label: '总用户',
    icon: 'solar:users-group-rounded-bold',
    color: 'primary',
    status: '',
  },
  {
    key: 'todayNew',
    label: '今日新增',
    icon: 'solar:user-plus-rounded-bold',
    color: 'success',
  },
  { key: 'active30d', label: '30日活跃', icon: 'solar:bolt-bold', color: 'info' },
  {
    key: 'deactivated',
    label: '已禁用',
    icon: 'solar:shield-warning-bold',
    color: 'error',
    status: 'DEACTIVATED',
  },
];

export function KpiSummary({ onApplyStatus, refreshKey }: KpiSummaryProps) {
  const [data, setData] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError(false);

    userManageApi
      .stats(ctrl.signal)
      .then((result) => {
        if (!ctrl.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });

    return () => ctrl.abort();
  }, [refreshKey, retry]);

  if (error) {
    return (
      <Alert
        severity="error"
        sx={{ mb: 3 }}
        action={
          <Button color="inherit" onClick={() => setRetry((count) => count + 1)}>
            重试
          </Button>
        }
      >
        用户统计暂不可用
      </Alert>
    );
  }

  return (
    <Box
      sx={{
        gap: 2,
        mb: 3,
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
      }}
    >
      {KPI_ITEMS.map((item) => (
        <Card
          key={item.key}
          component={item.status === undefined ? 'div' : ButtonBase}
          onClick={item.status === undefined ? undefined : () => onApplyStatus(item.status ?? '')}
          sx={(theme) => ({
            p: 2,
            width: 1,
            gap: 1.5,
            display: 'flex',
            textAlign: 'left',
            alignItems: 'center',
            justifyContent: 'flex-start',
            transition: theme.transitions.create('box-shadow', {
              duration: theme.transitions.duration.standard,
            }),
            '&:hover': {
              boxShadow: item.status !== undefined ? theme.customShadows?.z8 : undefined,
            },
          })}
        >
          <Box
            sx={(theme) => ({
              width: 40,
              height: 40,
              display: 'grid',
              flexShrink: 0,
              borderRadius: 1.25,
              placeItems: 'center',
              color: `${item.color}.main`,
              bgcolor: varAlpha(theme.vars.palette[item.color].mainChannel, 0.08),
            })}
          >
            <Iconify icon={item.icon} width={22} />
          </Box>

          <Stack spacing={0.25}>
            <Typography variant="caption" color="text.secondary">
              {item.label}
            </Typography>
            {loading ? (
              <Skeleton width={56} height={32} />
            ) : (
              <Typography variant="h4">{data?.[item.key] ?? '—'}</Typography>
            )}
          </Stack>
        </Card>
      ))}
    </Box>
  );
}
