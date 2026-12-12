import type {
  FactorDef,
  FactorDetail,
  FactorCategory,
  CustomFactorTestResponse,
} from 'src/api/factor';

import { useRef, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import Skeleton from '@mui/material/Skeleton';
import TextField from '@mui/material/TextField';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { fmtTradeDate } from 'src/utils/format-time';

import {
  factorApi,
  createCustomFactor,
  updateCustomFactor,
  testCustomExpression,
} from 'src/api/factor';

import { WriteDialog, useDialogSubmission } from 'src/components/write-dialog';

import { CATEGORY_LABELS, FACTOR_CATEGORIES } from './constants';

interface FactorCustomDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  tradeDate: string | null;
  editFactor?: Pick<FactorDef, 'name' | 'id'> | null;
}

export function FactorCustomDialog({ open, editFactor, ...props }: FactorCustomDialogProps) {
  if (!open) return null;
  return editFactor ? (
    <EditSession
      key={JSON.stringify([editFactor.id, editFactor.name])}
      {...props}
      target={editFactor}
    />
  ) : (
    <FactorForm {...props} />
  );
}

type FormProps = Omit<FactorCustomDialogProps, 'open' | 'editFactor'>;
type Target = Pick<FactorDef, 'name' | 'id'>;

function EditSession({ target, ...props }: FormProps & { target: Target }) {
  const { id, name } = target;
  const [detail, setDetail] = useState<FactorDetail | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    factorApi
      .detail(name, signal)
      .then((result) => {
        if (signal.aborted) return;
        if (
          result.id !== id ||
          result.name !== name ||
          result.isBuiltin !== false ||
          typeof result.expression !== 'string' ||
          !result.expression.trim()
        ) {
          setError('因子详情与当前记录不匹配或缺少表达式，请刷新后重试');
          return;
        }
        setDetail(result);
      })
      .catch(() => {
        if (!signal.aborted) setError('加载因子详情失败');
      });
    return () => controller.abort();
  }, [id, name, attempt]);

  if (detail) return <FactorForm {...props} detail={detail} target={target} />;
  return (
    <WriteDialog title="编辑自定义因子" onClose={props.onClose} submitting={false} maxWidth="md">
      {error ? (
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              onClick={() => {
                setError('');
                setAttempt((value) => value + 1);
              }}
            >
              重试
            </Button>
          }
        >
          {error}
        </Alert>
      ) : (
        <Box role="status">正在加载因子详情…</Box>
      )}
    </WriteDialog>
  );
}

function FactorForm({
  onClose,
  onSuccess,
  tradeDate,
  detail,
  target,
}: FormProps & { detail?: FactorDetail; target?: Target }) {
  const isEdit = !!detail;
  const [newName, setNewName] = useState('');
  const name = target?.name ?? newName;
  const [label, setLabel] = useState(detail?.label ?? '');
  const [description, setDescription] = useState(detail?.description ?? '');
  const [category, setCategory] = useState<FactorCategory>(detail?.category ?? 'CUSTOM');
  const [expression, setExpression] = useState(detail?.expression ?? '');
  const { submit, submitting, error, setError } = useDialogSubmission();
  const testSequence = useRef(0);

  const [testResult, setTestResult] = useState<CustomFactorTestResponse | null>(null);
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState('');

  useEffect(() => {
    setTesting(false);
    setTestError('');
    setTestResult(null);
    return () => {
      testSequence.current += 1;
    };
  }, [expression, tradeDate]);

  const handleTest = async () => {
    if (!expression.trim()) return;
    if (!tradeDate) {
      setTestError('无法确定最近有效交易日，未发送试算请求');
      return;
    }
    const sequence = ++testSequence.current;
    setTesting(true);
    setTestError('');
    setTestResult(null);
    try {
      const res = await testCustomExpression({ expression, tradeDate });
      if (testSequence.current === sequence) setTestResult(res);
    } catch {
      if (testSequence.current === sequence) setTestError('试算失败，请检查表达式语法');
    } finally {
      if (testSequence.current === sequence) setTesting(false);
    }
  };

  const handleSubmit = () => {
    if (target && (detail?.name !== target.name || detail.id !== target.id)) {
      setError('因子已切换，请重新打开编辑框');
      return;
    }
    if (!name.trim() || !label.trim() || !expression.trim()) {
      setError('请填写必填字段');
      return;
    }
    const fields = { label: label.trim(), category, expression };
    void submit(
      async () => {
        if (target) {
          await updateCustomFactor({ name: target.name, ...fields, description });
        } else {
          await createCustomFactor({
            name: name.trim(),
            ...fields,
            description: description || undefined,
          });
        }
      },
      () => {
        onSuccess();
        onClose();
      },
      isEdit ? '更新因子失败' : '创建因子失败'
    );
  };

  return (
    <WriteDialog
      maxWidth="md"
      title={isEdit ? '编辑自定义因子' : '创建自定义因子'}
      submitting={submitting}
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel={isEdit ? '保存' : '创建'}
    >
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Box sx={{ display: 'flex', gap: 2, mt: 1, mb: 2 }}>
        <TextField
          label="因子标识"
          value={name}
          onChange={(e) => setNewName(e.target.value)}
          size="small"
          disabled={isEdit || submitting}
          required
          placeholder="my_factor"
          sx={{ flex: 1 }}
        />
        <TextField
          label="中文名称"
          disabled={submitting}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          size="small"
          required
          placeholder="我的因子"
          sx={{ flex: 1 }}
        />
        <TextField
          disabled={submitting}
          select
          size="small"
          sx={{ minWidth: 120 }}
          value={category}
          label="分类"
          onChange={(e) => setCategory(e.target.value as FactorCategory)}
        >
          {FACTOR_CATEGORIES.map((value) => (
            <MenuItem key={value} value={value}>
              {CATEGORY_LABELS[value]}
            </MenuItem>
          ))}
        </TextField>
      </Box>

      <TextField
        label="描述"
        disabled={submitting}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        size="small"
        fullWidth
        sx={{ mb: 2 }}
      />

      <TextField
        label="表达式"
        disabled={submitting}
        value={expression}
        onChange={(e) => setExpression(e.target.value)}
        multiline
        minRows={3}
        maxRows={6}
        fullWidth
        required
        placeholder="例如：close / rolling_mean(close, 20) - 1"
        sx={{ mb: 2, fontFamily: 'monospace' }}
      />

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
        <Button
          variant="outlined"
          size="small"
          onClick={handleTest}
          disabled={submitting || testing || !expression.trim() || !tradeDate}
        >
          {testing ? '试算中...' : '试算表达式'}
        </Button>
      </Box>

      {!tradeDate && <Alert severity="warning">暂无可用的因子快照交易日，表达式试算已停用。</Alert>}

      {testing && <Skeleton variant="rectangular" height={120} sx={{ borderRadius: 1 }} />}
      {testError && <Alert severity="error">{testError}</Alert>}

      {testResult && (
        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
            试算结果（{fmtTradeDate(testResult.tradeDate)}）· 有效值 {testResult.stats.nonNull}/
            {testResult.stats.count}
            {testResult.stats.mean != null && ` · 均值 ${testResult.stats.mean.toFixed(4)}`}
          </Typography>
          <TableContainer sx={{ maxHeight: 200 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>股票代码</TableCell>
                  <TableCell>名称</TableCell>
                  <TableCell align="right">因子值</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {testResult.samples.map((s) => (
                  <TableRow key={s.tsCode}>
                    <TableCell>{s.tsCode}</TableCell>
                    <TableCell>{s.name}</TableCell>
                    <TableCell align="right">
                      {s.value != null ? s.value.toFixed(4) : '--'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}
    </WriteDialog>
  );
}
