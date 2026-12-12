import type { SignalRule } from 'src/api/event-study';

import dayjs from 'dayjs';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { useListRequest } from 'src/hooks/use-list-request';

import { listSignalRules, getEventCalendar } from 'src/api/event-study';

import { Label } from 'src/components/label';
import { Iconify } from 'src/components/iconify';

import { DataState } from './_shared/data-state';
import { SIGNAL_TYPE_CONFIG } from './constants';
import { EventCalendarHeatmap } from './event-calendar-heatmap';

// ----------------------------------------------------------------------

function loadCalendar() {
  const today = dayjs();
  return getEventCalendar({
    startDate: today.subtract(60, 'day').format('YYYYMMDD'),
    endDate: today.format('YYYYMMDD'),
  });
}

async function loadActiveRules(signal: AbortSignal) {
  const active: SignalRule[] = [];
  let seen = 0;
  for (let page = 1; active.length < 5; page += 1) {
    signal.throwIfAborted();
    const { items, total } = await listSignalRules({ page, pageSize: 50 }, signal);
    seen += items.length;
    active.push(...items.filter((rule) => rule.status === 'ACTIVE'));
    if (seen >= total) break;
    if (!items.length) throw new Error('规则列表加载不完整');
  }
  return active.slice(0, 5);
}

export function OverviewTab() {
  const calendar = useListRequest(loadCalendar, { errorMessage: '加载日历失败' });
  const rules = useListRequest(loadActiveRules, { errorMessage: '加载活跃规则失败' });

  return (
    <Stack spacing={3}>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 8 }}>
          <DataState
            loading={calendar.loading}
            error={calendar.error}
            onRetry={calendar.reload}
            empty={!calendar.data?.cells.length}
            emptyText="该时段暂无事件"
            skeletonHeight={360}
          >
            {calendar.data && <EventCalendarHeatmap data={calendar.data} />}
          </DataState>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
                <Iconify
                  icon="solar:fire-bold"
                  width={18}
                  sx={{ mr: 1, verticalAlign: 'middle', color: 'warning.main' }}
                />
                活跃规则
              </Typography>
              <DataState
                loading={rules.loading}
                error={rules.error}
                onRetry={rules.reload}
                empty={!rules.data?.length}
                emptyText="暂无活跃规则"
                skeletonHeight={168}
              >
                <Stack spacing={1.5}>
                  {rules.data?.map((rule) => {
                    const cfg = SIGNAL_TYPE_CONFIG[rule.signalType];
                    return (
                      <Box
                        key={rule.id}
                        sx={{
                          p: 1.5,
                          border: 1,
                          borderColor: 'divider',
                          borderRadius: 1,
                        }}
                      >
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Typography variant="body2" fontWeight={600} sx={{ flex: 1 }}>
                            {rule.name}
                          </Typography>
                          <Label color={cfg.color as 'success' | 'error' | 'info'}>
                            {cfg.label}
                          </Label>
                        </Stack>
                        <Typography variant="caption" sx={{ mt: 0.5, color: 'text.disabled' }}>
                          规则统计能力尚未开放
                        </Typography>
                      </Box>
                    );
                  })}
                </Stack>
              </DataState>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Stack>
  );
}
