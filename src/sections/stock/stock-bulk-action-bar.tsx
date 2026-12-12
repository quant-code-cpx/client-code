import { varAlpha } from 'minimal-shared/utils';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';

import { WATCHLIST_BATCH_LIMIT } from 'src/api/watchlist-limits';

import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------

type StockBulkActionBarProps = {
  selectedCount: number;
  onAddToWatchlist: () => void;
  onClear: () => void;
};

export function StockBulkActionBar({
  selectedCount,
  onAddToWatchlist,
  onClear,
}: StockBulkActionBarProps) {
  const theme = useTheme();

  if (selectedCount <= 0) return null;

  return (
    <Box
      sx={{
        px: 2.5,
        py: 1.25,
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        bgcolor: varAlpha(theme.vars.palette.primary.mainChannel, 0.08),
        borderTop: `1px dashed ${theme.vars.palette.divider}`,
      }}
    >
      <Typography
        variant="subtitle2"
        sx={(currentTheme) => ({
          color: 'primary.dark',
          ...currentTheme.applyStyles('dark', { color: 'primary.light' }),
        })}
      >
        已选 {selectedCount} 只
      </Typography>

      {selectedCount > WATCHLIST_BATCH_LIMIT && (
        <Typography color="warning.main" variant="body2">
          每次最多加入 {WATCHLIST_BATCH_LIMIT} 只，请减少选择。
        </Typography>
      )}
      <Box sx={{ flexGrow: 1 }} />

      <Stack direction="row" spacing={1.25}>
        <Button
          variant="contained"
          size="small"
          startIcon={<Iconify icon="solar:star-bold" />}
          disabled={selectedCount > WATCHLIST_BATCH_LIMIT}
          onClick={onAddToWatchlist}
        >
          加入自选股
        </Button>

        <Button
          variant="outlined"
          size="small"
          startIcon={<Iconify icon="solar:close-circle-bold" />}
          onClick={onClear}
        >
          清空选择
        </Button>
      </Stack>
    </Box>
  );
}
