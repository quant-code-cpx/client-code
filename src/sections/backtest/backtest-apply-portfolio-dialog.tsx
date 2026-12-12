import type { ApplyBacktestRequest } from 'src/api/portfolio';

import { useId, useRef, useState } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Radio from '@mui/material/Radio';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import FormLabel from '@mui/material/FormLabel';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import RadioGroup from '@mui/material/RadioGroup';
import FormControl from '@mui/material/FormControl';
import LinearProgress from '@mui/material/LinearProgress';
import FormControlLabel from '@mui/material/FormControlLabel';

import { useListRequest } from 'src/hooks/use-list-request';

import { fNumber } from 'src/utils/format-number';

import {
  applyBacktest,
  listPortfolios,
  createApplyBacktestIdempotencyKey,
} from 'src/api/portfolio';

// ----------------------------------------------------------------------
import { WriteDialog, useDialogSubmission } from 'src/components/write-dialog';

interface BacktestApplyPortfolioDialogProps {
  open: boolean;
  onClose: () => void;
  runId: string;
  initialCapital?: number | null;
  onSuccess: (portfolioId: string, portfolioName: string) => void;
}

type ApplyBacktestIntent = Omit<ApplyBacktestRequest, 'idempotencyKey'>;

export function BacktestApplyPortfolioDialog(props: BacktestApplyPortfolioDialogProps) {
  // 每次打开都创建独立的选择和写入意图，不沿用前一次导入目标。
  return props.open ? <ImportSession key={props.runId} {...props} /> : null;
}

function ImportSession({
  onClose,
  runId,
  initialCapital,
  onSuccess,
}: BacktestApplyPortfolioDialogProps) {
  const labelId = useId();
  const {
    data,
    loading: loadingList,
    error: listError,
    reload,
  } = useListRequest(listPortfolios, {
    errorMessage: '加载组合列表失败',
  });
  const portfolios = data ?? [];
  const [chosenId, setChosenId] = useState<string | null>(null);
  const selectedPortfolioId = chosenId ?? portfolios[0]?.id ?? '';
  const validTarget =
    !loadingList &&
    !listError &&
    !!selectedPortfolioId &&
    portfolios.some(({ id }) => id === selectedPortfolioId);
  const [createNew, setCreateNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [mode, setMode] = useState<'REPLACE' | 'MERGE'>('REPLACE');
  const { submitting: loading, error, submit } = useDialogSubmission();
  const canSubmit = !!runId && (createNew ? !!newName.trim() : validTarget);
  const submissionRef = useRef<{ fingerprint: string; idempotencyKey: string } | null>(null);

  const handleSubmit = () => {
    if (!canSubmit || loading) return;
    const intent: ApplyBacktestIntent = {
      backtestRunId: runId,
      ...(createNew ? { portfolioName: newName.trim() } : { portfolioId: selectedPortfolioId }),
      mode,
    };
    const fingerprint = JSON.stringify(intent);
    if (submissionRef.current?.fingerprint !== fingerprint) {
      submissionRef.current = { fingerprint, idempotencyKey: createApplyBacktestIdempotencyKey() };
    }
    const { idempotencyKey } = submissionRef.current;
    void submit(
      () => applyBacktest({ ...intent, idempotencyKey }),
      (result) => {
        onSuccess(result.portfolioId, result.portfolioName);
        onClose();
      },
      '导入失败，请重试'
    );
  };

  return (
    <WriteDialog
      title="将回测持仓导入组合"
      onClose={onClose}
      maxWidth="sm"
      submitting={loading}
      onSubmit={handleSubmit}
      submitLabel="确认导入"
      submitDisabled={!canSubmit}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pt: 1 }}>
        {!createNew && loadingList && <LinearProgress aria-label="加载目标组合" />}
        {!createNew && listError && (
          <Alert
            severity="error"
            action={
              <Button color="inherit" onClick={reload}>
                重试
              </Button>
            }
          >
            加载组合列表失败{listError !== '加载组合列表失败' && '（' + listError + '）'}
          </Alert>
        )}
        {!createNew && !loadingList && !listError && !portfolios.length && (
          <Alert severity="info">暂无可导入的组合，请选择新建组合。</Alert>
        )}
        {error && <Alert severity="error">{error}</Alert>}

        {/* Create new toggle */}
        <FormControlLabel
          control={
            <Switch
              checked={createNew}
              onChange={(e) => setCreateNew(e.target.checked)}
              disabled={loading}
            />
          }
          label="新建组合"
        />

        {createNew ? (
          <>
            <TextField
              label="组合名称"
              required
              size="small"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              disabled={loading}
              autoFocus
            />
            <TextField
              label="初始资金（元）"
              size="small"
              value={initialCapital == null ? '待确认' : fNumber(initialCapital)}
              helperText="新组合沿用本次回测的初始资金"
              slotProps={{ input: { readOnly: true } }}
            />
          </>
        ) : (
          <FormControl
            size="small"
            fullWidth
            disabled={loadingList || loading || !!listError || !portfolios.length}
          >
            <InputLabel id={labelId}>目标组合</InputLabel>
            <Select
              labelId={labelId}
              label="目标组合"
              value={selectedPortfolioId}
              onChange={(e) => setChosenId(e.target.value)}
            >
              {portfolios.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.name}
                </MenuItem>
              ))}
              {portfolios.length === 0 && !loadingList && (
                <MenuItem disabled>暂无组合，请先新建</MenuItem>
              )}
            </Select>
          </FormControl>
        )}

        <Divider />

        {/* Mode */}
        <FormControl disabled={loading}>
          <FormLabel sx={{ mb: 1, fontSize: 14 }}>导入模式</FormLabel>
          <RadioGroup value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} row>
            <FormControlLabel
              value="REPLACE"
              control={<Radio />}
              label="替换（清空原持仓后全量导入）"
            />
            <FormControlLabel value="MERGE" control={<Radio />} label="合并（与现有持仓合并）" />
          </RadioGroup>
        </FormControl>

        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          导入数据为回测结束日的持仓快照
        </Typography>
      </Box>
    </WriteDialog>
  );
}
