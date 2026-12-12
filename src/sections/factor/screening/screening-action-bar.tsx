import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';

import { WATCHLIST_BATCH_LIMIT } from 'src/api/watchlist-limits';

import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------

type Props = {
  disabled: boolean;
  pageCount: number;
  subscriptionBlocked?: boolean;
  selectedCount: number;
  totalCount: number;
  canSavePreset: boolean;
  onClearSelection: () => void;
  onAddToWatchlist: () => void;
  onSavePreset: () => void;
  onSaveStrategy: () => void;
  onQuickBacktest: () => void;
  onCreateSubscription: () => void;
};

export function ScreeningActionBar({
  disabled,
  pageCount,
  subscriptionBlocked,
  selectedCount,
  totalCount,
  canSavePreset,
  onClearSelection,
  onAddToWatchlist,
  onSavePreset,
  onSaveStrategy,
  onQuickBacktest,
  onCreateSubscription,
}: Props) {
  const hasSelection = selectedCount > 0;
  const targetCount = hasSelection ? selectedCount : pageCount;

  return (
    <Box
      sx={{
        position: 'sticky',
        bottom: 16,
        mt: 2,
        mb: 1,
        p: 1.5,
        borderRadius: 2,
        bgcolor: 'background.paper',
        boxShadow: (t) => t.customShadows?.z16 ?? 4,
        border: 1,
        borderColor: 'divider',
        zIndex: 4,
      }}
    >
      <Stack direction={{ xs: 'column', md: 'row' }} alignItems="center" spacing={1.5}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {hasSelection
            ? `自选目标 · 已选 ${selectedCount} 只 / 共 ${totalCount} 只`
            : `自选目标 · 当前页 ${pageCount} 只 / 共 ${totalCount} 只`}
        </Typography>

        {targetCount > WATCHLIST_BATCH_LIMIT && (
          <Typography variant="body2" color="warning.main">
            每次最多加入 {WATCHLIST_BATCH_LIMIT} 只，请减少选择。
          </Typography>
        )}
        {hasSelection && (
          <Button size="small" variant="text" onClick={onClearSelection}>
            清空选择
          </Button>
        )}

        <Box sx={{ flexGrow: 1 }} />

        <Stack direction="row" spacing={1} flexWrap="wrap">
          <Button
            size="small"
            variant="contained"
            startIcon={<Iconify icon="solar:notebook-bookmark-bold" width={16} />}
            onClick={onAddToWatchlist}
            disabled={disabled || targetCount === 0 || targetCount > WATCHLIST_BATCH_LIMIT}
          >
            加入自选股
          </Button>

          <Tooltip title="保存当前条件到本地预设">
            <span>
              <Button
                size="small"
                variant="outlined"
                startIcon={<Iconify icon="solar:diskette-bold" width={16} />}
                onClick={onSavePreset}
                disabled={!canSavePreset}
              >
                保存预设
              </Button>
            </span>
          </Tooltip>

          <Tooltip title="仅保存因子条件与排序，不固定勾选的股票">
            <span>
              <Button
                size="small"
                variant="outlined"
                startIcon={<Iconify icon="solar:star-bold" width={16} />}
                onClick={onSaveStrategy}
                disabled={disabled || targetCount === 0}
              >
                保存策略
              </Button>
            </span>
          </Tooltip>

          <Tooltip title="按因子条件进行历史回测，不固定勾选的股票">
            <span>
              <Button
                size="small"
                variant="outlined"
                startIcon={<Iconify icon="solar:test-tube-bold" width={16} />}
                onClick={onQuickBacktest}
                disabled={disabled || targetCount === 0}
              >
                快速回测
              </Button>
            </span>
          </Tooltip>

          <Tooltip
            title={
              subscriptionBlocked
                ? '订阅仅支持全市场条件，请清空勾选并选择全市场重新运行'
                : '使用当前因子条件创建全市场订阅'
            }
          >
            <span>
              <Button
                size="small"
                variant="outlined"
                startIcon={<Iconify icon="solar:bell-bold" width={16} />}
                onClick={onCreateSubscription}
                disabled={disabled || subscriptionBlocked}
              >
                创建订阅
              </Button>
            </span>
          </Tooltip>
        </Stack>
      </Stack>
    </Box>
  );
}
