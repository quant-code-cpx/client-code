import type { AdminAuditAction, AdminAuditRequest } from 'src/api/factor';

import dayjs from 'dayjs';
import { useState, useCallback } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import Skeleton from '@mui/material/Skeleton';
import TextField from '@mui/material/TextField';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableContainer from '@mui/material/TableContainer';
import TablePagination from '@mui/material/TablePagination';

import { adminAuditLog } from 'src/api/factor';

import { DatePicker } from 'src/components/date-picker';

import { ADMIN_AUDIT_ACTION_LABELS } from '../constants';
import { useAdminRecords, formatAdminTime } from './use-admin-records';

export function FactorAdminAuditTable() {
  const [query, setQuery] = useState<AdminAuditRequest>({ page: 1, pageSize: 20 });
  const [user, setUser] = useState('');
  const [action, setAction] = useState<AdminAuditAction | ''>('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const invalidDate = start && end && start > end;
  const invalidId = user !== '' && (!Number.isSafeInteger(Number(user)) || Number(user) < 1);
  const load = useCallback(() => adminAuditLog(query), [query]);
  const { data, error, refresh } = useAdminRecords(load);
  return (
    <Box>
      <Stack
        direction="row"
        useFlexGap
        flexWrap="wrap"
        spacing={1.5}
        alignItems="center"
        sx={{ mb: 2 }}
      >
        <TextField
          label="操作者 ID"
          size="small"
          type="number"
          error={invalidId}
          value={user}
          onChange={(e) => setUser(e.target.value)}
          sx={{ width: 140 }}
        />
        <TextField
          select
          label="操作类型"
          size="small"
          value={action}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
          onChange={(e) => setAction(e.target.value as typeof action)}
          sx={{ minWidth: 140 }}
        >
          <MenuItem value="">全部</MenuItem>
          {Object.entries(ADMIN_AUDIT_ACTION_LABELS).map(([key, label]) => (
            <MenuItem key={key} value={key}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        <DatePicker
          label="从"
          value={start ? dayjs(start) : null}
          onChange={(v) => setStart(v?.format('YYYYMMDD') ?? '')}
          sx={{ width: 170 }}
        />
        <DatePicker
          label="至"
          value={end ? dayjs(end) : null}
          onChange={(v) => setEnd(v?.format('YYYYMMDD') ?? '')}
          sx={{ width: 170 }}
        />
        <Button
          variant="outlined"
          disabled={!!invalidDate || invalidId}
          onClick={() =>
            setQuery({
              page: 1,
              pageSize: query.pageSize,
              operatorId: user ? Number(user) : undefined,
              action: action || undefined,
              startDate: start || undefined,
              endDate: end || undefined,
            })
          }
        >
          查询
        </Button>
        <Button onClick={refresh}>刷新</Button>
      </Stack>
      {invalidDate && <Alert severity="warning">开始日期不能晚于结束日期</Alert>}
      {error ? (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={refresh}>
              重试
            </Button>
          }
        >
          {error}
        </Alert>
      ) : !data ? (
        <Skeleton height={140} />
      ) : !data.items.length ? (
        <Alert severity="info">暂无可用审计记录</Alert>
      ) : (
        <>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {['时间（北京时间）', '操作者', '操作类型', '影响因子', 'IP', '结果'].map(
                    (title) => (
                      <TableCell key={title}>{title}</TableCell>
                    )
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {data.items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatAdminTime(row.createdAt)}</TableCell>
                    <TableCell>{row.operator ?? '—'}</TableCell>
                    <TableCell>{ADMIN_AUDIT_ACTION_LABELS[row.action] ?? row.action}</TableCell>
                    <TableCell sx={{ overflowWrap: 'anywhere', maxWidth: 300 }}>
                      {row.factorNames.join('、') || '—'}
                    </TableCell>
                    <TableCell>{row.ip ?? '—'}</TableCell>
                    <TableCell sx={{ overflowWrap: 'anywhere' }}>
                      {row.success ? '成功' : '失败'}
                      {row.message && ` · ${row.message}`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={data.total}
            page={query.page - 1}
            rowsPerPage={query.pageSize}
            rowsPerPageOptions={[20, 50, 100]}
            labelRowsPerPage="每页"
            onPageChange={(_, page) => setQuery({ ...query, page: page + 1 })}
            onRowsPerPageChange={(e) =>
              setQuery({ ...query, page: 1, pageSize: Number(e.target.value) })
            }
          />
        </>
      )}
    </Box>
  );
}
