import type { HoldingDetailItem, UpdateHoldingInput } from 'src/api/portfolio';

import { useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import TextField from '@mui/material/TextField';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { parsePortfolioAmount } from './portfolio-amount';

// ----------------------------------------------------------------------

interface HoldingEditDialogProps {
  open: boolean;
  holding: HoldingDetailItem | null;
  onClose: () => void;
  onConfirm: (data: UpdateHoldingInput) => Promise<void>;
  submitting: boolean;
}

export function HoldingEditDialog({
  open,
  holding,
  onClose,
  onConfirm,
  submitting,
}: HoldingEditDialogProps) {
  const [quantity, setQuantity] = useState('');
  const [avgCost, setAvgCost] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && holding) {
      setQuantity(String(holding.quantity));
      setAvgCost(String(holding.avgCost));
      setError('');
    }
  }, [open, holding]);

  const handleSubmit = async () => {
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
    if (!holding?.id) {
      setError('持仓标识缺失，请刷新组合后重试');
      return;
    }
    setError('');
    try {
      await onConfirm({ holdingId: holding.id, quantity: qty, avgCost: cost });
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存持仓失败，请重试');
    }
  };

  return (
    <Dialog open={open} onClose={!submitting ? onClose : undefined} maxWidth="sm" fullWidth>
      <DialogTitle>编辑持仓</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {holding && (
            <Box>
              <TextField
                label="股票代码"
                value={holding.tsCode}
                disabled
                fullWidth
                sx={{ mb: 1 }}
              />
              <TextField label="股票名称" value={holding.stockName} disabled fullWidth />
            </Box>
          )}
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
        <Button color="inherit" onClick={onClose} disabled={submitting}>
          取消
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting}
          loading={submitting}
        >
          保存
        </Button>
      </DialogActions>
    </Dialog>
  );
}
