import type { OmitAction, HoldingDetailItem, RebalancePlanResponse } from 'src/api/portfolio';

import { useId, useRef, useState } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Select from '@mui/material/Select';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import InputLabel from '@mui/material/InputLabel';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import FormControl from '@mui/material/FormControl';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import TableContainer from '@mui/material/TableContainer';

import { fCurrency } from 'src/utils/format-number';

import { rebalancePlan } from 'src/api/portfolio';

import { Label } from 'src/components/label';
import { Iconify } from 'src/components/iconify';
import {
  stockItemFromCode,
  StockSearchAutocomplete,
} from 'src/components/stock-search-autocomplete';

import {
  SKIP_REASONS,
  stockFromHolding,
  EMPTY_REBALANCE_TARGET,
  type RebalanceTargetRow,
  buildRebalanceOrderText,
  REBALANCE_ACTION_LABELS,
  REBALANCE_ACTION_COLORS,
  toOptionalRebalanceNumber,
} from './portfolio-rebalance-model';

// ----------------------------------------------------------------------

interface RebalancePlanDialogProps {
  open: boolean;
  onClose: () => void;
  portfolioId: string;
  holdings: HoldingDetailItem[];
  totalAssets?: number;
}

export function PortfolioRebalanceDialog({
  open,
  onClose,
  holdings,
  totalAssets,
  portfolioId,
}: RebalancePlanDialogProps) {
  const nextRowKey = useRef(0);
  const omitActionLabelId = useId();
  const [targets, setTargets] = useState<RebalanceTargetRow[]>([EMPTY_REBALANCE_TARGET]);
  const [omitUnspecified, setOmitUnspecified] = useState<OmitAction>('HOLD');
  const [totalValue, setTotalValue] = useState('');
  const [commissionRate, setCommissionRate] = useState('0.0003');
  const [stampDutyRate, setStampDutyRate] = useState('0.0005');
  const [minCommission, setMinCommission] = useState('5');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [copyMessage, setCopyMessage] = useState('');
  const [result, setResult] = useState<RebalancePlanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const totalWeight = targets.reduce((sum, target) => sum + (target.targetWeight || 0), 0);
  const locked = loading || result !== null;
  const duplicate =
    new Set(targets.map((row) => row.stock?.tsCode).filter(Boolean)).size <
    targets.filter((row) => row.stock).length;
  const weightOk =
    !duplicate &&
    totalWeight <= 100 + 1e-10 &&
    targets.length > 0 &&
    targets.every(
      ({ stock, targetWeight }) =>
        stock?.tsCode &&
        targetWeight !== '' &&
        Number.isFinite(targetWeight) &&
        targetWeight >= 0 &&
        targetWeight <= 100
    );

  function addRow() {
    const row = { ...EMPTY_REBALANCE_TARGET, rowKey: 'added-' + nextRowKey.current++ };
    setTargets((prev) => [...prev, row]);
  }

  function removeRow(idx: number) {
    setTargets((prev) => prev.filter((_, index) => index !== idx));
  }

  function updateRow(idx: number, patch: Partial<RebalanceTargetRow>) {
    setTargets((prev) => prev.map((row, index) => (index === idx ? { ...row, ...patch } : row)));
  }

  function handleUseCurrentHoldings() {
    if (locked || !holdings.length) return;
    const base = toOptionalRebalanceNumber(totalValue) ?? totalAssets;
    if (
      base == null ||
      !Number.isFinite(base) ||
      base <= 0 ||
      holdings.some(
        (h) => h.marketValue == null || !Number.isFinite(h.marketValue) || h.marketValue <= 0
      )
    ) {
      setError('缺少持仓市值或有效的组合总资产，无法带入。请核对最新报价。');
      return;
    }
    setError('');
    setTargets(
      holdings.map((holding) => ({
        rowKey: 'held-' + holding.tsCode,
        fromHolding: true,
        stock: stockFromHolding(holding),
        // 组合净资产含现金，详情中的 weight 仅表示股票之间的相对占比。
        targetWeight: (holding.marketValue! / base) * 100,
      }))
    );
    setResult(null);
    setCopyMessage('');
  }

  function handleClose() {
    setTargets([EMPTY_REBALANCE_TARGET]);
    setOmitUnspecified('HOLD');
    setTotalValue('');
    setCommissionRate('0.0003');
    setStampDutyRate('0.0005');
    setMinCommission('5');
    setAdvancedOpen(false);
    setCopyMessage('');
    setResult(null);
    setError('');
    onClose();
  }

  const handleGenerate = async () => {
    if (!weightOk || locked) return;
    const parsedTotalValue = toOptionalRebalanceNumber(totalValue);
    const parsedCommissionRate = toOptionalRebalanceNumber(commissionRate);
    const parsedStampDutyRate = toOptionalRebalanceNumber(stampDutyRate);
    const parsedMinCommission = toOptionalRebalanceNumber(minCommission);

    if (
      [parsedTotalValue, parsedCommissionRate, parsedStampDutyRate, parsedMinCommission].some(
        (value) => value !== undefined && (!Number.isFinite(value) || value < 0)
      )
    ) {
      setError('高级参数必须是非负的有效数字');
      return;
    }

    if (parsedTotalValue === 0) {
      setError('总市值覆盖必须大于 0，留空则使用当前组合估值');
      return;
    }
    setLoading(true);
    setError('');
    setCopyMessage('');
    setResult(null);
    try {
      const res = await rebalancePlan({
        portfolioId,
        omitUnspecified,
        totalValue: parsedTotalValue,
        commissionRate: parsedCommissionRate,
        stampDutyRate: parsedStampDutyRate,
        minCommission: parsedMinCommission,
        targets: targets.map((target) => ({
          tsCode: target.stock?.tsCode.trim().toUpperCase() ?? '',
          targetWeight: Number(target.targetWeight) / 100,
        })),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成调仓计划失败');
    } finally {
      setLoading(false);
    }
  };

  const canCopy =
    result?.summary.isFeasible === true &&
    result.summary.skipped === 0 &&
    !result.actions.some((action) => action.action === 'SKIP') &&
    result.actions.some((action) => action.deltaQuantity !== 0);
  const handleCopyOrders = async () => {
    if (!result || !canCopy) return;
    try {
      await navigator.clipboard.writeText(buildRebalanceOrderText(result.actions));
      setCopyMessage('委托清单已复制，可粘贴到券商或交易笔记中。');
    } catch {
      setCopyMessage('复制失败，请手动选择表格内容复制。');
    }
  };

  const actions = result?.actions ?? [];

  return (
    <Dialog open={open} onClose={!loading ? handleClose : undefined} maxWidth="md" fullWidth>
      <DialogTitle>生成调仓计划</DialogTitle>

      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {copyMessage && (
            <Alert severity={copyMessage.startsWith('复制失败') ? 'warning' : 'success'}>
              {copyMessage}
            </Alert>
          )}

          <Box>
            <Box
              sx={{
                mb: 1.5,
                display: 'flex',
                gap: 1,
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Typography variant="subtitle2">目标持仓权重</Typography>
              <Button
                size="small"
                variant="outlined"
                disabled={locked || holdings.length === 0}
                onClick={handleUseCurrentHoldings}
                startIcon={<Iconify icon="solar:wallet-bold" />}
              >
                从当前持仓带入
              </Button>
            </Box>

            <Typography variant="body2" color="text.secondary">
              权重以含现金的组合总资产为基准。填 0% 表示清仓，未指定的持仓按高级参数处理。
            </Typography>
            {duplicate && <Alert severity="warning">目标股票不能重复，请合并或删除重复行。</Alert>}
            {weightOk && totalWeight === 0 && (
              <Alert severity="warning">
                所有指定股票的目标均为清仓，请核对清单。此操作只生成研究计划。
              </Alert>
            )}
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>股票</TableCell>
                    <TableCell align="right" sx={{ width: 150 }}>
                      目标权重 (%)
                    </TableCell>
                    <TableCell width={48} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {targets.map((row, idx) => (
                    <TableRow key={row.rowKey}>
                      <TableCell>
                        <StockSearchAutocomplete
                          fullWidth
                          value={row.stock ?? stockItemFromCode(null)}
                          disabled={locked}
                          placeholder="输入股票代码或名称"
                          onChange={(stock) => updateRow(idx, { stock })}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <TextField
                          size="small"
                          type="number"
                          value={
                            row.fromHolding && row.targetWeight !== '' && row.targetWeight >= 1e-6
                              ? Number(row.targetWeight.toFixed(6))
                              : row.targetWeight
                          }
                          onChange={(event) =>
                            updateRow(idx, {
                              fromHolding: false,
                              targetWeight:
                                event.target.value === '' ? '' : Number(event.target.value),
                            })
                          }
                          disabled={locked}
                          slotProps={{
                            htmlInput: {
                              'aria-label': `第${idx + 1}项目标权重（%）`,
                              min: 0,
                              max: 100,
                              step: 'any',
                            },
                          }}
                          sx={{ width: 144 }}
                        />
                      </TableCell>
                      <TableCell>
                        <Tooltip title="移除行">
                          <span>
                            <IconButton
                              size="small"
                              onClick={() => removeRow(idx)}
                              disabled={locked || targets.length === 1}
                              aria-label="移除行"
                            >
                              <Iconify icon="solar:trash-bin-trash-bold" width={18} />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            <Box
              sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1 }}
            >
              <Button
                size="small"
                startIcon={<Iconify icon="solar:add-circle-bold" />}
                onClick={addRow}
                disabled={locked}
              >
                添加行
              </Button>
              <Typography
                variant="caption"
                sx={{
                  color:
                    totalWeight > 100 ? 'error.main' : weightOk ? 'success.main' : 'text.secondary',
                }}
              >
                合计权重：{totalWeight.toFixed(1)}%
              </Typography>
            </Box>
          </Box>

          <Divider />

          <Box>
            <Button
              size="small"
              color="inherit"
              onClick={() => setAdvancedOpen((value) => !value)}
              endIcon={
                <Iconify
                  icon={advancedOpen ? 'solar:alt-arrow-up-bold' : 'solar:alt-arrow-down-bold'}
                />
              }
            >
              高级成本参数
            </Button>
            <Collapse in={advancedOpen}>
              <Box
                sx={{
                  gap: 2,
                  mt: 2,
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                }}
              >
                <TextField
                  disabled={locked}
                  size="small"
                  label="佣金率"
                  value={commissionRate}
                  onChange={(event) => setCommissionRate(event.target.value)}
                  helperText="默认 0.0003"
                />
                <TextField
                  disabled={locked}
                  size="small"
                  label="最小佣金"
                  value={minCommission}
                  onChange={(event) => setMinCommission(event.target.value)}
                  helperText="默认 ¥5"
                />
                <TextField
                  disabled={locked}
                  size="small"
                  label="印花税率"
                  value={stampDutyRate}
                  onChange={(event) => setStampDutyRate(event.target.value)}
                  helperText="卖出侧估算，默认 0.0005"
                />
                <TextField
                  disabled={locked}
                  size="small"
                  label="总市值覆盖"
                  value={totalValue}
                  onChange={(event) => setTotalValue(event.target.value)}
                  helperText="不填则使用后端当前组合估值"
                />
                <FormControl size="small" disabled={locked}>
                  <InputLabel id={omitActionLabelId}>未指定持仓</InputLabel>
                  <Select
                    labelId={omitActionLabelId}
                    label="未指定持仓"
                    value={omitUnspecified}
                    onChange={(event) => setOmitUnspecified(event.target.value as OmitAction)}
                  >
                    <MenuItem value="HOLD">保持不动</MenuItem>
                    <MenuItem value="SELL">卖出清仓</MenuItem>
                  </Select>
                </FormControl>
              </Box>
            </Collapse>
          </Box>

          {result && (
            <>
              <Divider />
              <Box>
                <Box
                  sx={{
                    display: 'flex',
                    gap: 1,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    mb: 1.5,
                  }}
                >
                  <Typography variant="subtitle2">调仓操作清单</Typography>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      预估交易成本：{fCurrency(result.estimatedCost)}
                    </Typography>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={!canCopy}
                      onClick={handleCopyOrders}
                    >
                      复制委托清单
                    </Button>
                  </Box>
                </Box>

                {!result.summary.isFeasible && (
                  <Alert severity="error" sx={{ mb: 1 }}>
                    现金不足或计划不可行，预计调仓后现金为 {fCurrency(result.summary.cashAfter)}
                    。请重新配置。
                  </Alert>
                )}
                {result.summary.skipped > 0 && (
                  <Alert severity="warning" sx={{ mb: 1 }}>
                    有 {result.summary.skipped} 项跳过，计划未完整执行，请检查原因后重新配置。
                  </Alert>
                )}
                <TableContainer sx={{ maxHeight: 340 }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell>股票代码</TableCell>
                        <TableCell>名称</TableCell>
                        <TableCell>操作</TableCell>
                        <TableCell align="right">变化数量</TableCell>
                        <TableCell align="right">目标数量</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {actions.map((action) => (
                        <TableRow key={`${action.tsCode}-${action.action}`} hover>
                          <TableCell>{action.tsCode}</TableCell>
                          <TableCell>{action.stockName}</TableCell>
                          <TableCell>
                            <Label color={REBALANCE_ACTION_COLORS[action.action] ?? 'default'}>
                              {REBALANCE_ACTION_LABELS[action.action] ?? action.action}
                            </Label>
                            {action.action === 'SKIP' && (
                              <Typography variant="caption" sx={{ ml: 1 }}>
                                {SKIP_REASONS[action.skipReason ?? ''] ?? '暂不可调仓'}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{
                              color:
                                action.deltaQuantity > 0
                                  ? 'error.main'
                                  : action.deltaQuantity < 0
                                    ? 'success.main'
                                    : 'text.secondary',
                            }}
                          >
                            {action.deltaQuantity > 0 ? '+' : ''}
                            {action.deltaQuantity}
                          </TableCell>
                          <TableCell align="right">{action.targetQuantity}</TableCell>
                        </TableRow>
                      ))}
                      {actions.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} align="center" sx={{ color: 'text.secondary' }}>
                            本次未生成调仓明细
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>

                <Typography
                  variant="caption"
                  sx={{ display: 'block', mt: 1, color: 'text.secondary' }}
                >
                  说明：以上为研究参考计划，不会自动执行，系统也不连接券商。
                </Typography>
              </Box>
            </>
          )}
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose} disabled={loading}>
          {result ? '关闭' : '取消'}
        </Button>
        {!result && (
          <Button
            variant="contained"
            onClick={handleGenerate}
            disabled={loading || !weightOk}
            loading={loading}
          >
            {loading ? '生成中…' : '生成计划'}
          </Button>
        )}
        {result && (
          <Button
            variant="outlined"
            onClick={() => {
              setResult(null);
              setError('');
              setCopyMessage('');
            }}
          >
            重新配置
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
