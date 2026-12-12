import { useId } from 'react';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Chip from '@mui/material/Chip';
import Tabs from '@mui/material/Tabs';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import FormControl from '@mui/material/FormControl';

import { useWatchlistGroups } from 'src/hooks/use-watchlist-groups';

type Source = 'watchlist' | 'paste';
type Props = {
  source: Source;
  onSourceChange: (source: Source) => void;
  groupId: number | null;
  onGroupChange: (id: number) => void;
  count: number;
  loading: boolean;
  error: string;
  onRetry: () => void;
  pasteText: string;
  onPasteChange: (value: string) => void;
  invalidTokens: string[];
};

export function StockUniverseSelector({
  source: tab,
  onSourceChange,
  groupId,
  onGroupChange,
  count,
  loading,
  error,
  onRetry,
  pasteText,
  onPasteChange,
  invalidTokens,
}: Props) {
  const labelId = useId();
  const {
    groups: watchlists,
    error: groupError,
    loading: groupLoading,
    retry,
  } = useWatchlistGroups();

  return (
    <Box>
      <Tabs value={tab} onChange={(_, v) => onSourceChange(v)} sx={{ mb: 2 }}>
        <Tab value="watchlist" label="自选股" />
        <Tab value="paste" label="手动粘贴" />
      </Tabs>

      {tab === 'watchlist' && (
        <Stack spacing={1.5}>
          {(groupError || error) && (
            <Alert
              severity="error"
              action={
                <Button color="inherit" onClick={groupError ? retry : onRetry}>
                  重试
                </Button>
              }
            >
              {groupError || error}
            </Alert>
          )}
          <FormControl size="small" disabled={groupLoading || !!groupError} sx={{ maxWidth: 320 }}>
            <InputLabel id={labelId}>自选股分组</InputLabel>
            <Select
              labelId={labelId}
              value={groupId ?? ''}
              label="自选股分组"
              onChange={(e) => onGroupChange(Number(e.target.value))}
            >
              {watchlists.length === 0 && (
                <MenuItem value="" disabled>
                  暂无自选股分组
                </MenuItem>
              )}
              {watchlists.map((w) => (
                <MenuItem key={w.id} value={w.id}>
                  {w.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Typography variant="caption" color="text.secondary">
            {groupLoading
              ? '正在加载分组…'
              : loading
                ? '正在加载分组股票…'
                : !watchlists.length && !groupError
                  ? '暂无自选股分组，可切换至手动粘贴'
                  : `已导入 ${count} 只股票`}
          </Typography>
        </Stack>
      )}

      {tab === 'paste' && (
        <Stack spacing={1.5}>
          <TextField
            label="股票代码列表"
            value={pasteText}
            onChange={(e) => onPasteChange(e.target.value)}
            multiline
            minRows={3}
            maxRows={6}
            fullWidth
            placeholder="支持 6 位数字 + .SH/.SZ/.BJ；逗号 / 换行 / 空格分隔，如 000001.SZ, 600036.SH"
          />
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="caption" color="text.secondary">
              已识别 {count} 只
            </Typography>
            {invalidTokens.length > 0 && (
              <>
                <Typography
                  variant="caption"
                  sx={(theme) => ({
                    color: theme.vars.palette.warning.darker,
                    ...theme.applyStyles('dark', {
                      color: theme.vars.palette.warning.light,
                    }),
                  })}
                >
                  {invalidTokens.length} 个无效:
                </Typography>
                {invalidTokens.slice(0, 5).map((t) => (
                  <Chip key={t} label={t} size="small" color="warning" variant="outlined" />
                ))}
              </>
            )}
          </Stack>
        </Stack>
      )}
    </Box>
  );
}
