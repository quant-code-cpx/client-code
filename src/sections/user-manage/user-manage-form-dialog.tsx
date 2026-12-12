import type {
  UserRole,
  CreateUserDto,
  UserManageItem,
  AdminUpdateUserDto,
} from 'src/api/user-manage';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';

import { usePermission } from 'src/permission';
import { ROLE_LABEL, profileChanges } from 'src/api/user-manage';

import { WriteDialog, useDialogSubmission } from 'src/components/write-dialog';

import { QuotaField } from './quota-field';
import { PasswordResult } from './password-result';
import { PasswordFields } from './password-fields';
import {
  validateQuota,
  validateEmail,
  validateAccount,
  validateNickname,
  validatePassword,
} from './user-manage-utils';

import type { PasswordOutcome } from './password-result';

// ----------------------------------------------------------------------

type Mode = 'create' | 'edit';

type UserManageFormDialogProps = {
  open: boolean;
  mode: Mode;
  row?: UserManageItem | null;
  onClose: () => void;
  /** 返回服务端生成的初始密码，供界面展示 */
  onCreate: (data: CreateUserDto) => Promise<string>;
  onUpdate: (data: AdminUpdateUserDto) => Promise<void>;
};

// 创建时，ADMIN 只能创建 USER；SUPER_ADMIN 可创建 ADMIN 和 USER
function useCreatableRoles(): { value: UserRole; label: string }[] {
  const { canManage } = usePermission();
  const options: { value: UserRole; label: string }[] = [];
  if (canManage('ADMIN')) options.push({ value: 'ADMIN', label: ROLE_LABEL.ADMIN });
  if (canManage('USER')) options.push({ value: 'USER', label: ROLE_LABEL.USER });
  return options;
}

export function UserManageFormDialog(props: UserManageFormDialogProps) {
  if (!props.open || (props.mode === 'edit' && !props.row)) return null;
  return <UserForm key={props.mode === 'edit' ? props.row?.id : 'create'} {...props} />;
}

function UserForm({ mode, row, onClose, onCreate, onUpdate }: UserManageFormDialogProps) {
  const creatableRoles = useCreatableRoles();

  // 创建模式字段
  const [account, setAccount] = useState('');
  const [newNickname, setNewNickname] = useState('');
  const [newRole, setNewRole] = useState<UserRole>(
    () => creatableRoles[creatableRoles.length - 1]?.value ?? 'USER'
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [createResult, setCreateResult] = useState<PasswordOutcome>(null);
  const [nickname, setNickname] = useState(row?.nickname ?? '');
  const [email, setEmail] = useState(row?.email ?? '');
  const [wechat, setWechat] = useState(row?.wechat ?? '');
  const [backtestQuota, setBacktestQuota] = useState(String(row?.backtestQuota ?? ''));
  const [watchlistLimit, setWatchlistLimit] = useState(String(row?.watchlistLimit ?? ''));
  const { submit, submitting, error, setError } = useDialogSubmission();

  const handleSubmit = () => {
    if (mode === 'create') {
      if (!validateAccount(account.trim())) {
        setError('账号需为 4–32 位字母、数字或下划线');
        return;
      }
      if (!validateNickname(newNickname)) {
        setError('昵称需为 1–32 个字符');
        return;
      }
      if (!validatePassword(password.trim())) {
        setError('密码至少 8 位，且需包含字母和数字');
        return;
      }
      if (password.trim() !== confirmPassword.trim()) {
        setError('两次输入的密码不一致');
        return;
      }
      void submit(
        () =>
          onCreate({
            account: account.trim(),
            nickname: newNickname.trim(),
            role: newRole,
            password: password.trim(),
          }),
        (initialPassword) => {
          setPassword('');
          setConfirmPassword('');
          setCreateResult({ password: initialPassword });
        }
      );
      return;
    }
    if (!row) return;
    if (nickname.trim() && !validateNickname(nickname)) {
      setError('昵称需为 1–32 个字符');
      return;
    }
    if (!validateEmail(email.trim())) {
      setError('邮箱格式不正确');
      return;
    }
    if (!validateQuota(backtestQuota)) {
      setError('回测配额需为“不限”或大于等于 0 的整数');
      return;
    }
    if (!validateQuota(watchlistLimit)) {
      setError('监控股票数上限需为“不限”或大于等于 0 的整数');
      return;
    }
    void submit(
      () =>
        onUpdate({
          id: row.id,
          ...profileChanges(row, { nickname, email, wechat }),
          backtestQuota: backtestQuota !== '' ? Number(backtestQuota) : undefined,
          watchlistLimit: watchlistLimit !== '' ? Number(watchlistLimit) : undefined,
        }),
      onClose
    );
  };

  const isCreate = mode === 'create';
  return (
    <WriteDialog
      maxWidth="xs"
      title={isCreate ? '创建用户' : '编辑用户信息'}
      submitting={submitting}
      onClose={onClose}
      onSubmit={createResult ? undefined : handleSubmit}
      submitLabel={isCreate ? '创建' : '保存'}
    >
      <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {createResult ? (
          <PasswordResult
            password={createResult.password}
            label="初始密码"
            message="用户创建成功！"
            autoClearSeconds={30}
            onChange={setCreateResult}
          />
        ) : isCreate ? (
          /* ── 创建表单 ── */
          <>
            <TextField
              disabled={submitting}
              label="账号"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              required
              autoFocus
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              disabled={submitting}
              label="昵称"
              value={newNickname}
              onChange={(e) => setNewNickname(e.target.value)}
              required
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              select
              disabled={submitting}
              label="角色"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
            >
              {creatableRoles.map((r) => (
                <MenuItem key={r.value} value={r.value}>
                  {r.label}
                </MenuItem>
              ))}
            </TextField>
            <PasswordFields
              label="初始密码"
              confirmLabel="确认密码"
              password={password}
              confirmPassword={confirmPassword}
              setPassword={setPassword}
              setConfirmPassword={setConfirmPassword}
              disabled={submitting}
            />
          </>
        ) : (
          <>
            <TextField
              disabled={submitting}
              label="昵称"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              disabled={submitting}
              label="邮箱"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              disabled={submitting}
              label="微信号"
              helperText="清空邮箱或微信号将移除对应联系方式。"
              value={wechat}
              onChange={(e) => setWechat(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <QuotaField
              disabled={submitting}
              label="回测配额"
              value={backtestQuota}
              onChange={setBacktestQuota}
            />
            <QuotaField
              disabled={submitting}
              label="监控股票数上限"
              value={watchlistLimit}
              onChange={setWatchlistLimit}
            />
          </>
        )}

        {error && <Alert severity="error">{error}</Alert>}
      </Box>
    </WriteDialog>
  );
}
