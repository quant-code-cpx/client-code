import type { SignalRule, EventTypeItem } from 'src/api/event-study';

import { useRef, useState } from 'react';

import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';
import TablePagination from '@mui/material/TablePagination';

import { listSignalRules, deleteSignalRule, updateSignalRule } from 'src/api/event-study';

import { Label } from 'src/components/label';
import { Iconify } from 'src/components/iconify';
import { ConfirmDialog } from 'src/components/confirm-dialog';

import { useAuth } from 'src/auth/context';

import { DataState } from './_shared/data-state';
import { useSignalScan } from './use-signal-scan';
import { useEventPage } from './_shared/use-event-page';
import { ProgressSnackbar } from './_shared/progress-snackbar';
import { EVENT_TYPE_LABELS, SIGNAL_TYPE_CONFIG } from './constants';
import { SignalRuleWizardDialog } from './signal-rule-wizard-dialog';

// ----------------------------------------------------------------------

type Props = {
  eventTypes: EventTypeItem[];
};

export function SignalRulesTab({ eventTypes }: Props) {
  const { role } = useAuth();
  const isAdmin = role === 'SUPER_ADMIN';

  const { result, loading, error, page, pageSize, setPage, setPageSize, reload } = useEventPage(
    listSignalRules,
    {},
    20,
    '加载规则失败'
  );
  const rules = result?.items ?? [];
  const scan = useSignalScan(reload);
  const [actionError, setActionError] = useState('');
  const [updating, setUpdating] = useState<number | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<SignalRule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SignalRule | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const deletingRef = useRef(false);

  const handleToggleStatus = async (rule: SignalRule) => {
    if (updating !== null) return;
    const newStatus = rule.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setUpdating(rule.id);
    setActionError('');
    try {
      await updateSignalRule(rule.id, { status: newStatus });
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '更新状态失败');
    } finally {
      setUpdating(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteSignalRule(deleteTarget.id);
      setDeleteTarget(null);
      reload();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : '删除失败');
    } finally {
      setDeleting(false);
      deletingRef.current = false;
    }
  };

  const eventTypeLabelFor = (type: string) =>
    EVENT_TYPE_LABELS[type as keyof typeof EVENT_TYPE_LABELS] ?? type;

  return (
    <Stack spacing={3}>
      {/* 操作栏 */}
      <Stack direction="row" spacing={1}>
        <Button
          variant="contained"
          startIcon={<Iconify icon="solar:add-circle-bold" />}
          onClick={() => {
            setEditingRule(null);
            setWizardOpen(true);
          }}
        >
          创建信号规则
        </Button>
        {isAdmin && (
          <Button
            variant="outlined"
            startIcon={<Iconify icon="solar:restart-bold" />}
            disabled={scan.busy}
            onClick={scan.start}
          >
            手动扫描
          </Button>
        )}
      </Stack>

      {actionError && (
        <Alert severity="error" onClose={() => setActionError('')}>
          {actionError}
        </Alert>
      )}
      {scan.queryError && (
        <Alert
          severity="warning"
          action={
            <>
              <Button color="inherit" onClick={scan.retry}>
                重试查询
              </Button>
              <Button color="inherit" onClick={scan.stopTracking}>
                停止跟踪
              </Button>
            </>
          }
        >
          扫描查询失败，{scan.queryError}。停止跟踪不会取消后台任务。
        </Alert>
      )}

      <Alert severity="info">
        规则统计与规则回测能力尚未开放；创建、编辑、启停和信号扫描不受影响。
      </Alert>

      <Card>
        <DataState
          loading={loading}
          error={error}
          onRetry={reload}
          empty={rules.length === 0}
          emptyText="暂无信号规则"
          skeletonHeight={280}
        >
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: 60 }}>ID</TableCell>
                  <TableCell sx={{ minWidth: 180 }}>名称</TableCell>
                  <TableCell sx={{ minWidth: 110 }}>事件类型</TableCell>
                  <TableCell sx={{ minWidth: 90 }}>信号类型</TableCell>
                  <TableCell sx={{ minWidth: 90 }}>状态</TableCell>
                  <TableCell align="right" sx={{ minWidth: 110 }}>
                    30 日命中
                  </TableCell>
                  <TableCell align="right" sx={{ minWidth: 80 }}>
                    命中率
                  </TableCell>
                  <TableCell sx={{ minWidth: 140 }}>最近触发</TableCell>
                  <TableCell sx={{ minWidth: 180 }}>操作</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rules.map((rule) => {
                  const signalCfg = SIGNAL_TYPE_CONFIG[rule.signalType];
                  return (
                    <TableRow key={rule.id} hover>
                      <TableCell>{rule.id}</TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {rule.name}
                        </Typography>
                        {rule.description && (
                          <Typography variant="caption" color="text.secondary">
                            {rule.description}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Label color="default">{eventTypeLabelFor(rule.eventType)}</Label>
                      </TableCell>
                      <TableCell>
                        <Label color={signalCfg.color as 'success' | 'error' | 'info'}>
                          {signalCfg.label}
                        </Label>
                      </TableCell>
                      <TableCell>
                        <Label color={rule.status === 'ACTIVE' ? 'success' : 'default'}>
                          {rule.status === 'ACTIVE' ? '活跃' : '已暂停'}
                        </Label>
                      </TableCell>
                      <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        未开放
                      </TableCell>
                      <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        未开放
                      </TableCell>
                      <TableCell>未开放</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5}>
                          <Tooltip title="编辑">
                            <IconButton
                              size="small"
                              aria-label="编辑"
                              onClick={() => {
                                setEditingRule(rule);
                                setWizardOpen(true);
                              }}
                            >
                              <Iconify icon="solar:pen-bold" width={16} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="规则回测尚未开放">
                            <span>
                              <IconButton
                                size="small"
                                aria-label="规则回测未开放"
                                color="primary"
                                disabled
                              >
                                <Iconify icon="solar:check-square-bold" width={16} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title={rule.status === 'ACTIVE' ? '暂停' : '启用'}>
                            <IconButton
                              size="small"
                              aria-label={rule.status === 'ACTIVE' ? '暂停' : '启用'}
                              color={rule.status === 'ACTIVE' ? 'warning' : 'success'}
                              disabled={updating !== null}
                              onClick={() => handleToggleStatus(rule)}
                            >
                              <Iconify
                                icon={
                                  rule.status === 'ACTIVE' ? 'solar:pause-bold' : 'solar:play-bold'
                                }
                                width={16}
                              />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="删除">
                            <IconButton
                              size="small"
                              aria-label="删除"
                              color="error"
                              disabled={updating === rule.id}
                              onClick={() => {
                                setDeleteError('');
                                setDeleteTarget(rule);
                              }}
                            >
                              <Iconify icon="solar:trash-bin-trash-bold" width={16} />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          <TablePagination
            component="div"
            count={result?.total ?? 0}
            page={page}
            rowsPerPage={pageSize}
            rowsPerPageOptions={[10, 20, 50]}
            onPageChange={(_, next) => setPage(next)}
            onRowsPerPageChange={(event) => setPageSize(Number(event.target.value))}
            labelRowsPerPage="每页行数"
          />
        </DataState>
      </Card>

      {/* 创建/编辑向导 */}
      <SignalRuleWizardDialog
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onSaved={reload}
        editingRule={editingRule}
        eventTypes={eventTypes}
      />

      {/* 删除确认 */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title="确认删除"
        confirmLabel="删除"
        submitting={deleting}
        onClose={() => {
          if (!deletingRef.current) setDeleteTarget(null);
        }}
        onConfirm={handleDelete}
        content={
          <Stack spacing={2}>
            <Typography>确定删除信号规则「{deleteTarget?.name}」吗？此操作不可撤销。</Typography>
            {deleteError && <Alert severity="error">{deleteError}</Alert>}
          </Stack>
        }
      />

      {scan.notice && <ProgressSnackbar open={scan.open} onClose={scan.dismiss} {...scan.notice} />}
    </Stack>
  );
}
