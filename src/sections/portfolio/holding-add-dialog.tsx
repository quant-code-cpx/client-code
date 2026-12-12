import type { StockSearchItem } from 'src/api/stock';
import type { AddHoldingInput } from 'src/api/portfolio';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import TextField from '@mui/material/TextField';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { StockSearchAutocomplete } from 'src/components/stock-search-autocomplete';

import { parsePortfolioAmount } from './portfolio-amount';

interface HoldingAddDialogProps {
  open: boolean;
  portfolioId: string;
  onClose: () => void;
  onConfirm: (data: AddHoldingInput) => Promise<void>;
  submitting: boolean;
}

export function HoldingAddDialog({
  open,
  portfolioId,
  onClose,
  onConfirm,
  submitting,
}: HoldingAddDialogProps) {
  const [selectedStock, setSelectedStock] = useState<StockSearchItem | null>(null);
  const [quantity, setQuantity] = useState('');
  const [avgCost, setAvgCost] = useState('');
  const [error, setError] = useState('');

  const handleClose = () => {
    setSelectedStock(null);
    setQuantity('');
    setAvgCost('');
    setError('');
    onClose();
  };

  const handleSubmit = async () => {
    if (!selectedStock) {
      setError('请选择股票');
      return;
    }
    const qty = Number(quantity);
    if (
      !/^\d+$/.test(quantity.trim()) ||
      !Number.isSafeInteger(qty) ||
      qty <= 0 ||
      qty > 2_147_483_647
    ) {
      setError('持仓数量必须是正整数');
      return;
    }
    const cost = parsePortfolioAmount(avgCost);
    if (cost === null) {
      setError('平均成本应为非负数，最多 4 位小数');
      return;
    }
    setError('');
    try {
      await onConfirm({ portfolioId, tsCode: selectedStock.tsCode, quantity: qty, avgCost: cost });
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存持仓失败，请重试');
    }
  };

  return (
    <Dialog open={open} onClose={!submitting ? handleClose : undefined} maxWidth="sm" fullWidth>
      <DialogTitle>添加持仓</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <StockSearchAutocomplete
            fullWidth
            disabled={submitting}
            label="搜索股票"
            value={selectedStock}
            onChange={setSelectedStock}
          />
          <TextField
            label="持仓数量（股）"
            type="number"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            slotProps={{ htmlInput: { min: 1, step: 1 } }}
            disabled={submitting}
          />
          <TextField
            label="平均成本（元/股）"
            type="number"
            value={avgCost}
            onChange={(e) => setAvgCost(e.target.value)}
            slotProps={{ htmlInput: { min: 0, step: 0.0001 } }}
            disabled={submitting}
          />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={handleClose} disabled={submitting}>
          取消
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting || !selectedStock}
          loading={submitting}
        >
          添加
        </Button>
      </DialogActions>
    </Dialog>
  );
}
