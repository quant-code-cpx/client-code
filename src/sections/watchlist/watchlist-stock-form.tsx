import type { StockSearchItem } from 'src/api/stock';
import type { WatchlistStock } from 'src/api/watchlist';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import TextField from '@mui/material/TextField';

import { addStock, updateStock } from 'src/api/watchlist';

import { WriteDialog, useDialogSubmission } from 'src/components/write-dialog';
import { StockSearchAutocomplete } from 'src/components/stock-search-autocomplete';

type Props = {
  stock?: WatchlistStock;
  watchlistId: number;
  onClose: () => void;
  onSuccess: (result: WatchlistStock) => void;
};

export function WatchlistStockForm({ stock, watchlistId, onClose, onSuccess }: Props) {
  const [selectedStock, setSelectedStock] = useState<StockSearchItem | null>(null);
  const [notes, setNotes] = useState(stock?.notes ?? '');
  const [tagsInput, setTagsInput] = useState(stock?.tags?.join(', ') ?? '');
  const [targetPrice, setTargetPrice] = useState(stock?.targetPrice?.toString() ?? '');
  const { submit, submitting, error, setError } = useDialogSubmission();

  const handleSubmit = () => {
    if (
      !Number.isSafeInteger(watchlistId) ||
      watchlistId <= 0 ||
      (stock && (!Number.isSafeInteger(stock.id) || stock.id <= 0))
    ) {
      setError('自选组或股票标识无效，请刷新后重试');
      return;
    }
    const tsCode = stock?.tsCode ?? selectedStock?.tsCode;
    if (!tsCode) {
      setError('请选择股票');
      return;
    }
    const text = notes.trim();
    const tags = tagsInput
      .split(/[,，]/)
      .map((tag) => tag.trim())
      .filter(Boolean);
    const price = targetPrice.trim() ? Number(targetPrice) : null;
    if (Array.from(text).length > 500) {
      setError('备注不能超过 500 个字符');
      return;
    }
    if (tags.length > 10 || tags.some((tag) => Array.from(tag).length > 30)) {
      setError('最多填写 10 个标签，每个标签不能超过 30 个字符');
      return;
    }
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      setError('请输入非负目标价，留空可清除。');
      return;
    }
    void submit(
      () =>
        stock
          ? updateStock({
              watchlistId,
              stockId: stock.id,
              notes: text || null,
              tags,
              targetPrice: price,
            })
          : addStock({
              watchlistId,
              tsCode,
              ...(text && { notes: text }),
              ...(tags.length > 0 && { tags }),
              ...(price !== null && { targetPrice: price }),
            }),
      (result) => {
        onClose();
        onSuccess(result);
      }
    );
  };

  return (
    <WriteDialog
      title={stock ? `编辑 ${stock.tsCode}` : '添加股票'}
      maxWidth="sm"
      submitting={submitting}
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel={stock ? '保存' : '添加'}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {!stock && (
          <StockSearchAutocomplete
            label="股票代码"
            value={selectedStock}
            onChange={setSelectedStock}
            fullWidth
            disabled={submitting}
          />
        )}
        <TextField
          label="备注"
          multiline
          rows={stock ? 3 : 2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={submitting}
        />
        <TextField
          label="标签（逗号分隔）"
          placeholder="例：白酒,消费,龙头"
          value={tagsInput}
          onChange={(e) => setTagsInput(e.target.value)}
          disabled={submitting}
        />
        <TextField
          label="目标价"
          type="number"
          value={targetPrice}
          onChange={(e) => setTargetPrice(e.target.value)}
          disabled={submitting}
          slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
        />
      </Box>
    </WriteDialog>
  );
}
