import { varAlpha } from 'minimal-shared/utils';
import { useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Divider from '@mui/material/Divider';
import { useTheme } from '@mui/material/styles';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';

import { fmtTradeDate } from 'src/utils/format-time';

import { useAuth } from 'src/auth';
import { DashboardContent } from 'src/layouts/dashboard';
import { usePermission } from 'src/permission/use-permission';

import { Iconify } from 'src/components/iconify';

import { marketSession } from '../market-session';
import { DashboardQuickNav } from '../dashboard-quick-nav';
import { DashboardSectorWind } from '../dashboard-sector-wind';
import { DashboardMarketPulse } from '../dashboard-market-pulse';
import { DashboardSystemStatus } from '../dashboard-system-status';
import { DashboardCapitalRadar } from '../dashboard-capital-radar';
import { DashboardSignalCenter } from '../dashboard-signal-center';
import { DashboardNewsHighlights } from '../dashboard-news-highlights';
import { DashboardMainFlowRanking } from '../dashboard-main-flow-ranking';
import { DashboardMarketTemperature } from '../dashboard-market-temperature';

// ----------------------------------------------------------------------

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 12) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function useMarketClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      setNow(new Date());
      timer = setTimeout(refresh, 60000 - (Date.now() % 60000));
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return now;
}

export function OverviewDashboardView() {
  const theme = useTheme();
  const { userProfile } = useAuth();
  const { hasMinRole } = usePermission();
  const isAdmin = hasMinRole('ADMIN');

  const [refreshKey, setRefreshKey] = useState(0);
  const handleRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const [latestTradeDate, setLatestTradeDate] = useState<string | null>(null);

  // latestTradeDate is reported back by DashboardMarketTemperature (avoids a duplicate fetchSentiment here)
  const handleTradeDateResolved = useCallback((date: string) => {
    setLatestTradeDate(date);
  }, []);

  const displayName = userProfile?.nickname || userProfile?.account || '';
  const now = useMarketClock();
  const marketOpen = marketSession(now);

  return (
    <DashboardContent maxWidth="xl">
      {/* ═══ Hero Header ═══ */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 2,
          mb: 1.5,
        }}
      >
        <Box>
          <Typography component="h1" variant="h4" sx={{ fontWeight: 800 }}>
            {getGreeting()}
            {displayName ? `，${displayName}` : ''}
          </Typography>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 0.5 }}>
            {/* Market status badge */}
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                px: 1,
                py: 0.25,
                borderRadius: 1,
                bgcolor: marketOpen
                  ? varAlpha(theme.vars.palette.success.mainChannel, 0.12)
                  : varAlpha(theme.vars.palette.text.disabledChannel, 0.08),
              }}
            >
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  bgcolor: marketOpen ? 'success.main' : 'text.disabled',
                  ...(marketOpen && {
                    animation: 'pulse 2s infinite',
                    '@keyframes pulse': {
                      '0%': {
                        boxShadow: `0 0 0 0 ${varAlpha(theme.vars.palette.success.mainChannel, 0.4)}`,
                      },
                      '70%': { boxShadow: '0 0 0 6px transparent' },
                      '100%': { boxShadow: '0 0 0 0 transparent' },
                    },
                  }),
                }}
              />
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 600,
                  fontSize: 12,
                  color: marketOpen ? 'success.main' : 'text.secondary',
                }}
              >
                {marketOpen == null ? '交易日历待更新' : marketOpen ? '交易中' : '已收盘'}
              </Typography>
            </Box>

            {latestTradeDate && (
              <>
                <Divider orientation="vertical" flexItem sx={{ height: 14, my: 'auto' }} />
                <Stack direction="row" alignItems="center" spacing={0.5}>
                  <Iconify icon="solar:calendar-bold" width={12} sx={{ color: 'text.disabled' }} />
                  <Typography variant="caption" sx={{ color: 'text.disabled', fontSize: 12 }}>
                    {fmtTradeDate(latestTradeDate)}
                  </Typography>
                </Stack>
              </>
            )}
          </Stack>
        </Box>

        <Tooltip title="刷新全部数据">
          <IconButton size="small" onClick={handleRefresh} aria-label="刷新全部数据">
            <Iconify icon="solar:refresh-bold" width={20} />
          </IconButton>
        </Tooltip>
      </Box>

      <Box>
        <DashboardMarketPulse refreshKey={refreshKey} />
        <Box sx={{ mb: 2, mt: 0.5 }}>
          <DashboardQuickNav />
        </Box>

        {/* ═══ Row 2: Three Intelligence Cards ═══ */}
        <Grid container spacing={3} sx={{ mb: 3 }} alignItems="stretch">
          <Grid size={{ xs: 12, md: 4 }}>
            <DashboardMarketTemperature
              refreshKey={refreshKey}
              onTradeDateResolved={handleTradeDateResolved}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <DashboardCapitalRadar refreshKey={refreshKey} />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <DashboardSignalCenter refreshKey={refreshKey} />
          </Grid>
        </Grid>

        {/* ═══ Row 3: Sector Wind + Main Flow Tracker ═══ */}
        <Grid container spacing={3} sx={{ mb: 3 }} alignItems="stretch">
          <Grid size={{ xs: 12, md: 5 }}>
            <DashboardSectorWind refreshKey={refreshKey} />
          </Grid>
          <Grid size={{ xs: 12, md: 7 }}>
            <DashboardMainFlowRanking refreshKey={refreshKey} />
          </Grid>
        </Grid>

        {/* 此区只展示新闻。组合、近期回测和报告卡片保留独立实现，不在首页发起请求。 */}
        <Box sx={{ mb: 3 }}>
          <DashboardNewsHighlights refreshKey={refreshKey} />
        </Box>

        {/* ═══ Row 5: System Status (Admin Only) ═══ */}
        {isAdmin && (
          <Box>
            <DashboardSystemStatus />
          </Box>
        )}
      </Box>
    </DashboardContent>
  );
}
