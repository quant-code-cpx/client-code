import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';

import { fDateTime } from 'src/utils/format-time';

import { Iconify } from 'src/components/iconify';

import { fmtTradeDate } from './anomaly-type-config';

// ----------------------------------------------------------------------

type Props = {
  /** 服务端最新交易日 YYYYMMDD（来自 list 响应任一条目，无则 -- ） */
  latestTradeDate: string | null;
  scannedAt: string | null;
  loading: boolean;
  onRefresh: () => void;
  scanning: boolean;
  onScan?: () => void;
};

export function AnomalyHeaderBar({
  latestTradeDate,
  scannedAt,
  loading,
  onRefresh,
  scanning,
  onScan,
}: Props) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      alignItems={{ xs: 'flex-start', sm: 'center' }}
      justifyContent="space-between"
      spacing={2}
      sx={{ mb: 3 }}
    >
      <Box>
        <Typography component="h1" variant="h4">
          异动监控
        </Typography>
        <Stack direction="row" spacing={1.5} sx={{ mt: 0.5 }}>
          <Typography variant="caption" color="text.secondary">
            最新数据：{fmtTradeDate(latestTradeDate)}
          </Typography>
          <Typography variant="caption" color="text.disabled">
            ·
          </Typography>
          <Typography variant="caption" color="text.secondary">
            扫描时间：{scannedAt ? fDateTime(scannedAt) : '--'}
          </Typography>
          <Typography variant="caption" color="text.disabled">
            ·
          </Typography>
          <Typography variant="caption" color="text.secondary">
            数据源：日行情、资金流向、涨跌停价格
          </Typography>
        </Stack>
      </Box>

      <Stack direction="row" spacing={1} alignItems="center">
        <Tooltip title="刷新">
          <span>
            <IconButton onClick={onRefresh} disabled={loading} size="small" aria-label="刷新">
              <Iconify icon="solar:refresh-bold" width={18} />
            </IconButton>
          </span>
        </Tooltip>
        {onScan && (
          <Button
            variant="outlined"
            color="warning"
            loading={scanning}
            startIcon={<Iconify icon="solar:target-bold" width={18} />}
            onClick={onScan}
          >
            立即扫描
          </Button>
        )}
      </Stack>
    </Stack>
  );
}
