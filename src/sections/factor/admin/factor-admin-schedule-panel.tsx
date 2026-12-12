import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';

import { adminScheduleInfo } from 'src/api/factor';

import { useAdminRecords, formatAdminTime } from './use-admin-records';

export function FactorAdminSchedulePanel() {
  const { data, error, refresh } = useAdminRecords(adminScheduleInfo);
  if (error)
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" onClick={refresh}>
            重试
          </Button>
        }
      >
        {error}
      </Alert>
    );
  if (!data) return <Skeleton height={120} />;
  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="subtitle2">调度计划 · 北京时间</Typography>
        <Button onClick={refresh}>刷新</Button>
      </Stack>
      {!data.items.length && <Alert severity="info">暂无调度计划</Alert>}
      {data.items.map((item) => (
        <Box key={item.id}>
          <Typography variant="subtitle1">{item.name}</Typography>
          <Typography variant="body2">
            {item.enabled ? '启用' : '停用'} · Cron {item.cronExpression} · {item.timeZone}
          </Typography>
          <Typography variant="body2">
            下次执行 {item.enabled ? formatAdminTime(item.nextRunAt) : '—'}
          </Typography>
          <Typography variant="body2">
            上次执行 {formatAdminTime(item.lastRunAt)} ·{' '}
            {item.lastStatus === 'SUCCEEDED'
              ? '成功'
              : item.lastStatus === 'FAILED'
                ? '失败'
                : '暂无记录'}
          </Typography>
          {item.lastError && <Alert severity="error">{item.lastError}</Alert>}
        </Box>
      ))}
    </Stack>
  );
}
