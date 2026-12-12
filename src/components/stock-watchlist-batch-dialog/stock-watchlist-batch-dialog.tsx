import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import FormControl from '@mui/material/FormControl';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { useWatchlistGroups } from 'src/hooks/use-watchlist-groups';

import { batchAddStocks } from 'src/api/watchlist';
import { WATCHLIST_BATCH_LIMIT } from 'src/api/watchlist-limits';

// ----------------------------------------------------------------------

type StockWatchlistBatchDialogProps = {
  open: boolean;
  tsCodes: string[];
  onClose: () => void;
  closeOnSuccess?: boolean;
  /** 成功后回调，参数为成功加入与跳过数量 */
  onSuccess: (added: number, skipped: number) => void;
};

export function StockWatchlistBatchDialog({ open, ...props }: StockWatchlistBatchDialogProps) {
  return open ? <BatchDialog {...props} /> : null;
}

function BatchDialog({
  tsCodes: targets,
  onClose,
  onSuccess,
  closeOnSuccess,
}: Omit<StockWatchlistBatchDialogProps, 'open'>) {
  // 打开时冻结本次目标，背景异动刷新不应改变即将写入的代码。
  const [tsCodes] = useState(() => Array.from(new Set(targets)));
  const { groups: watchlists, loading, error: groupError, retry } = useWatchlistGroups();
  const labelId = useId();
  const [choice, setChoice] = useState<number | null>(null);
  const selectedId = (
    choice === null
      ? (watchlists.find((w) => w.isDefault) ?? watchlists[0])
      : watchlists.find((w) => w.id === choice)
  )?.id;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ added: number; skipped: number } | null>(null);
  const blocked =
    loading ||
    submitting ||
    !!groupError ||
    selectedId == null ||
    !tsCodes.length ||
    tsCodes.length > WATCHLIST_BATCH_LIMIT;

  const handleSubmit = async () => {
    if (blocked || selectedId == null) return;

    setSubmitting(true);
    setError('');
    try {
      const res = await batchAddStocks({
        watchlistId: selectedId,
        stocks: tsCodes.map((code) => ({ tsCode: code })),
      });
      setResult(res);
      onSuccess(res.added, res.skipped);
      if (closeOnSuccess) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '批量加入失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onClose={submitting ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>{tsCodes.length === 1 ? '加入自选股' : '批量加入自选股'}</DialogTitle>

      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            将 {tsCodes.length} 只股票加入到所选自选股分组。重复标的将被跳过。
          </Typography>

          {tsCodes.length > WATCHLIST_BATCH_LIMIT && (
            <Alert severity="warning">每次最多加入 {WATCHLIST_BATCH_LIMIT} 只，请减少选择。</Alert>
          )}
          {loading && (
            <Typography role="status" variant="body2">
              正在加载自选分组…
            </Typography>
          )}
          {groupError && (
            <Alert
              severity="error"
              action={
                <Button color="inherit" onClick={retry}>
                  重试
                </Button>
              }
            >
              {groupError}
            </Alert>
          )}
          {!loading && !groupError && !watchlists.length && (
            <Alert
              severity="info"
              action={
                <Button color="inherit" onClick={retry}>
                  刷新
                </Button>
              }
            >
              暂无自选股分组，请先创建分组。
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}

          {result && (
            <Alert severity="success">
              成功加入 {result.added} 只，跳过 {result.skipped} 只重复标的
            </Alert>
          )}

          <FormControl
            size="small"
            fullWidth
            disabled={loading || submitting || !!result || !watchlists.length}
          >
            <InputLabel id={labelId}>目标自选股</InputLabel>
            <Select
              labelId={labelId}
              label="目标自选股"
              value={selectedId ?? ''}
              onChange={(e) => setChoice(Number(e.target.value))}
            >
              {watchlists.map((wl) => (
                <MenuItem key={wl.id} value={wl.id}>
                  {wl.name}
                  {wl.isDefault === true ? '（默认）' : ''}
                  {wl._count?.stocks != null ? ` · ${wl._count.stocks} 只` : ''}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          {result ? '关闭' : '取消'}
        </Button>
        {!result && (
          <Button variant="contained" onClick={handleSubmit} disabled={blocked}>
            {submitting ? '提交中…' : '确认加入'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
