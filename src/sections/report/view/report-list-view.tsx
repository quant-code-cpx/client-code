import type { SyntheticEvent } from 'react';
import type { AlertColor } from '@mui/material/Alert';
import type { ReportType, ReportStatus, ReportListItem } from 'src/api/report';

import { useRef, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Link from '@mui/material/Link';
import Card from '@mui/material/Card';
import Tabs from '@mui/material/Tabs';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Snackbar from '@mui/material/Snackbar';
import Collapse from '@mui/material/Collapse';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';
import TablePagination from '@mui/material/TablePagination';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';
import { RouterLink } from 'src/routes/components';
import { useAbsoluteUrl } from 'src/routes/hooks/use-absolute-url';

import { fDateTime } from 'src/utils/format-time';

import { DashboardContent } from 'src/layouts/dashboard';
import { listReports, deleteReport } from 'src/api/report';

import { Iconify } from 'src/components/iconify';
import { PageHeader } from 'src/components/page-header';
import { ConfirmDialog } from 'src/components/confirm-dialog';

import { formatFileSize } from '../utils/format-file-size';
import { ReportScheduleList } from '../report-schedule-list';
import { ReportGenerateDialog } from '../report-generate-dialog';
import { ReportTypeChip, ReportStatusChip } from '../components/report-chips';

const STATUS_FILTERS: { value: ReportStatus; label: string }[] = [
  { value: 'PENDING', label: '待生成' },
  { value: 'GENERATING', label: '生成中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'FAILED', label: '失败' },
];

type SnackbarState = { open: boolean; message: string; severity: AlertColor };

const initialSnackbar: SnackbarState = { open: false, message: '', severity: 'success' };

export function ReportListView() {
  const router = useRouter();
  const absoluteUrl = useAbsoluteUrl();

  const [currentTab, setCurrentTab] = useState('manual');
  const [filterType, setFilterType] = useState<ReportType | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<ReportStatus[]>([]);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const searchPending = searchInput.trim() !== keyword;
  const busy = loading || searchPending;
  const filtered = Boolean(filterType || keyword || statusFilter.length);
  const [error, setError] = useState<string>('');
  const [items, setItems] = useState<ReportListItem[]>([]);
  const [total, setTotal] = useState(0);

  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ReportListItem | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const [snackbar, setSnackbar] = useState<SnackbarState>(initialSnackbar);

  const showSnackbar = useCallback((message: string, severity: AlertColor = 'success') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const handleSnackbarClose = (_e?: SyntheticEvent | Event, reason?: string) => {
    if (reason === 'clickaway') return;
    setSnackbar((s) => ({ ...s, open: false }));
  };

  const applySearch = useCallback(() => {
    setKeyword(searchInput.trim());
    setPage(0);
  }, [searchInput]);

  useEffect(() => {
    if (!searchPending) return undefined;
    const timer = setTimeout(applySearch, 300);
    return () => clearTimeout(timer);
  }, [applySearch, searchPending]);

  const requestId = useRef(0);
  const fetchList = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const result = await listReports({
        type: filterType || undefined,
        keyword: keyword || undefined,
        statuses: statusFilter.length ? statusFilter : undefined,
        page: page + 1,
        pageSize,
      });
      if (id !== requestId.current) return;
      const lastPage = Math.max(0, Math.ceil(result.total / pageSize) - 1);
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setItems(result.items);
      setTotal(result.total);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err instanceof Error ? err.message : '加载失败，请稍后重试');
      setItems([]);
      setTotal(0);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [filterType, keyword, statusFilter, page, pageSize]);

  useEffect(() => {
    if (!searchPending) void fetchList();
    return () => {
      requestId.current += 1;
    };
  }, [fetchList, searchPending]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteSubmitting(true);
    try {
      await deleteReport({ reportId: deleteTarget.id });
      setDeleteTarget(null);
      showSnackbar('已删除');
      if (page > 0 && items.length === 1) setPage(page - 1);
      else fetchList();
    } catch (err) {
      showSnackbar(err instanceof Error ? err.message : '删除失败', 'error');
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const handleCopyLink = async (row: ReportListItem) => {
    const url = absoluteUrl(paths.research.report.detail(row.id));
    try {
      await navigator.clipboard.writeText(url);
      showSnackbar('链接已复制');
    } catch {
      showSnackbar('复制失败，请手动复制', 'warning');
    }
  };

  const clearFilters = () => {
    setSearchInput('');
    setKeyword('');
    setFilterType('');
    setStatusFilter([]);
    setPage(0);
  };

  const toggleStatus = (s: ReportStatus) => {
    applySearch();
    setStatusFilter((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  };

  return (
    <DashboardContent>
      <PageHeader
        title="量化报告"
        sx={{ mb: 3 }}
        action={
          currentTab === 'manual' && (
            <Button
              variant="contained"
              startIcon={<Iconify icon="solar:add-circle-bold" />}
              onClick={() => setGenerateDialogOpen(true)}
            >
              生成报告
            </Button>
          )
        }
      />

      <Tabs value={currentTab} onChange={(_, val) => setCurrentTab(val)} sx={{ mb: 3 }}>
        <Tab label="手动报告" value="manual" />
        <Tab label="定时报告" value="schedule" />
      </Tabs>

      {currentTab === 'manual' && (
        <>
          {/* Toolbar */}
          <Card sx={{ p: 2, mb: 2 }}>
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.5}
              alignItems={{ md: 'center' }}
            >
              <TextField
                size="small"
                label="搜索报告"
                placeholder="标题 / ID"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) applySearch();
                }}
                sx={{ minWidth: 240 }}
                slotProps={{
                  htmlInput: { maxLength: 200 },
                  input: {
                    startAdornment: (
                      <Iconify
                        icon="solar:magnifier-bold"
                        width={18}
                        sx={{ mr: 1, color: 'text.disabled' }}
                      />
                    ),
                  },
                }}
              />
              <TextField
                select
                size="small"
                label="类型"
                value={filterType}
                onChange={(e) => {
                  setFilterType(e.target.value as ReportType | '');
                  applySearch();
                }}
                sx={{ minWidth: 140 }}
              >
                <MenuItem value="">全部</MenuItem>
                <MenuItem value="BACKTEST">回测报告</MenuItem>
                <MenuItem value="STOCK">个股研报</MenuItem>
                <MenuItem value="PORTFOLIO">组合报告</MenuItem>
                <MenuItem value="STRATEGY_RESEARCH">策略研究</MenuItem>
              </TextField>

              <Typography variant="body2" color="text.secondary">
                状态
              </Typography>
              <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }}>
                {STATUS_FILTERS.map((s) => (
                  <Chip
                    key={s.value}
                    size="small"
                    label={s.label}
                    aria-pressed={statusFilter.includes(s.value)}
                    color={statusFilter.includes(s.value) ? 'primary' : 'default'}
                    variant={statusFilter.includes(s.value) ? 'filled' : 'outlined'}
                    onClick={() => toggleStatus(s.value)}
                  />
                ))}
              </Stack>

              {(filtered || searchPending) && (
                <Button size="small" onClick={clearFilters}>
                  清空筛选
                </Button>
              )}
              <Box sx={{ flex: 1 }} />

              <Typography variant="caption" color="text.secondary" role="status">
                {busy ? '查询中…' : error ? '查询失败' : `共 ${total} 份报告`}
              </Typography>
              <Tooltip title="刷新">
                <span>
                  <IconButton size="small" onClick={fetchList} disabled={busy} aria-label="刷新">
                    <Iconify icon="solar:refresh-bold" />
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
          </Card>

          <Collapse in={!!error && !busy}>
            <Alert
              severity="error"
              sx={{ mb: 2 }}
              action={
                <Button size="small" onClick={fetchList}>
                  重试
                </Button>
              }
            >
              {error}
            </Alert>
          </Collapse>

          <Card>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>标题</TableCell>
                    <TableCell>类型</TableCell>
                    <TableCell>格式</TableCell>
                    <TableCell>状态</TableCell>
                    <TableCell>文件大小</TableCell>
                    <TableCell>创建时间</TableCell>
                    <TableCell>完成时间</TableCell>
                    <TableCell align="right">操作</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {busy ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                        加载中…
                      </TableCell>
                    </TableRow>
                  ) : error ? null : items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                        {filtered
                          ? '没有匹配的报告，请调整筛选条件'
                          : '暂无报告，点击“生成报告”开始'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((row) => (
                      <TableRow key={row.id} hover>
                        <TableCell>
                          <Link
                            component={RouterLink}
                            href={paths.research.report.detail(row.id)}
                            variant="body2"
                            color="inherit"
                            underline="hover"
                          >
                            {row.title}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <ReportTypeChip type={row.type} />
                        </TableCell>
                        <TableCell>{row.format}</TableCell>
                        <TableCell>
                          <ReportStatusChip status={row.status} />
                        </TableCell>
                        <TableCell>{formatFileSize(row.fileSize)}</TableCell>
                        <TableCell>{fDateTime(row.createdAt)}</TableCell>
                        <TableCell>{row.completedAt ? fDateTime(row.completedAt) : '—'}</TableCell>
                        <TableCell align="right">
                          <Stack direction="row" spacing={0.25} justifyContent="flex-end">
                            <Tooltip title="查看">
                              <IconButton
                                size="small"
                                aria-label="查看"
                                onClick={() => router.push(paths.research.report.detail(row.id))}
                              >
                                <Iconify icon="solar:eye-bold" width={18} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="复制链接（仅有权限的账号可查看）">
                              <IconButton
                                size="small"
                                aria-label="复制链接"
                                onClick={() => handleCopyLink(row)}
                              >
                                <Iconify icon="solar:copy-bold" width={18} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="重新生成能力未开放">
                              <span>
                                <IconButton size="small" aria-label="重新生成（未开放）" disabled>
                                  <Iconify icon="solar:refresh-bold" width={18} />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title="删除">
                              <IconButton
                                size="small"
                                aria-label="删除"
                                color="error"
                                onClick={() => setDeleteTarget(row)}
                              >
                                <Iconify icon="solar:trash-bin-trash-bold" width={18} />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={busy ? -1 : total}
              disabled={busy || Boolean(error)}
              labelDisplayedRows={({ from, to, count }) =>
                busy || error ? '' : `${from}–${to}，共 ${count} 条`
              }
              getItemAriaLabel={(type) => (type === 'next' ? '下一页' : '上一页')}
              page={error ? 0 : page}
              rowsPerPage={pageSize}
              onPageChange={(_, newPage) => setPage(newPage)}
              onRowsPerPageChange={(e) => {
                setPageSize(parseInt(e.target.value, 10));
                setPage(0);
              }}
              rowsPerPageOptions={[10, 20, 50]}
              labelRowsPerPage="每页"
            />
          </Card>
        </>
      )}

      {currentTab === 'schedule' && <ReportScheduleList />}

      <ReportGenerateDialog
        open={generateDialogOpen}
        onClose={() => setGenerateDialogOpen(false)}
        onGenerated={() => {
          setGenerateDialogOpen(false);
          showSnackbar('已提交生成任务');
          fetchList();
        }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="确认删除"
        content={
          <Typography variant="body2" color="text.secondary">
            删除后无法恢复，确定要删除报告
            <Box component="span" sx={{ color: 'text.primary', mx: 0.5 }}>
              {deleteTarget?.title}
            </Box>
            吗？
          </Typography>
        }
        onClose={() => !deleteSubmitting && setDeleteTarget(null)}
        onConfirm={handleDelete}
        submitting={deleteSubmitting}
        confirmLabel="删除"
        confirmColor="error"
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3500}
        onClose={handleSnackbarClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={snackbar.severity} variant="filled" onClose={handleSnackbarClose}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </DashboardContent>
  );
}
