import type { UserRole, UserManageItem, UpdateUserRoleDto } from 'src/api/user-manage';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';

import { usePermission } from 'src/permission';
import { ROLE_LABEL } from 'src/api/user-manage';

import { WriteDialog, useDialogSubmission } from 'src/components/write-dialog';

type UserRoleDialogProps = {
  open: boolean;
  row: UserManageItem | null;
  onClose: () => void;
  onSubmit: (data: UpdateUserRoleDto) => Promise<void>;
};

export function UserRoleDialog({ open, row, ...props }: UserRoleDialogProps) {
  if (!open || !row) return null;
  return <UserRoleForm key={row.id} row={row} {...props} />;
}

function UserRoleForm({
  row,
  onClose,
  onSubmit,
}: Omit<UserRoleDialogProps, 'open' | 'row'> & { row: UserManageItem }) {
  const { canManage } = usePermission();
  const [role, setRole] = useState<Exclude<UserRole, 'SUPER_ADMIN'>>(
    row.role === 'ADMIN' ? 'ADMIN' : 'USER'
  );
  const [reason, setReason] = useState('');
  const { submit, submitting, error, setError } = useDialogSubmission();

  const roleOptions: Exclude<UserRole, 'SUPER_ADMIN'>[] = canManage('ADMIN')
    ? ['ADMIN', 'USER']
    : ['USER'];

  const handleSubmit = () => {
    if (!reason.trim()) {
      setError('请填写调整角色的原因，便于审计追溯');
      return;
    }

    void submit(
      () => onSubmit({ id: row.id, role, reason: reason.trim() }),
      onClose,
      '调整角色失败，请重试'
    );
  };

  return (
    <WriteDialog
      title="调整角色"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel="保存"
      maxWidth="xs"
    >
      <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Alert severity="warning" variant="outlined">
          角色调整会影响接口访问范围，并写入审计日志。超级管理员之间仍不可互相编辑或降权。
        </Alert>

        <TextField label="账号" value={row?.account ?? ''} disabled />

        <TextField
          fullWidth
          disabled={submitting}
          select
          label="目标角色"
          value={role}
          onChange={(event) => setRole(event.target.value as Exclude<UserRole, 'SUPER_ADMIN'>)}
        >
          {roleOptions.map((item) => (
            <MenuItem key={item} value={item}>
              {ROLE_LABEL[item]}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          label="调整原因"
          disabled={submitting}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          minRows={3}
          multiline
          required
          placeholder="例如：岗位变更，降为普通用户"
        />

        {error && <Alert severity="error">{error}</Alert>}
      </Box>
    </WriteDialog>
  );
}
