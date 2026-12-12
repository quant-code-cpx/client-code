import { useState } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';

import { WriteDialog, useDialogSubmission } from 'src/components/write-dialog';

import { PasswordResult } from './password-result';
import { PasswordFields } from './password-fields';
import { validatePassword } from './user-manage-utils';

import type { PasswordOutcome } from './password-result';

type UserManageResetPasswordDialogProps = {
  open: boolean;
  account: string;
  userId: number;
  onClose: () => void;
  /** 执行重置，返回服务端生成的新密码 */
  onReset: (id: number, newPassword: string) => Promise<string>;
};

export function UserManageResetPasswordDialog(props: UserManageResetPasswordDialogProps) {
  return props.open ? <ResetForm key={props.userId} {...props} /> : null;
}

function ResetForm({ account, userId, onClose, onReset }: UserManageResetPasswordDialogProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [result, setResult] = useState<PasswordOutcome>(null);
  const { submit, submitting, error, setError } = useDialogSubmission();

  const handleSubmit = () => {
    if (!newPassword.trim()) {
      setError('密码不能为空');
      return;
    }
    if (!validatePassword(newPassword.trim())) {
      setError('密码至少 8 位，且需包含字母和数字');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setError('两次输入的密码不一致');
      return;
    }
    void submit(
      () => onReset(userId, newPassword.trim()),
      (password) => {
        setNewPassword('');
        setConfirmPassword('');
        setResult({ password });
      }
    );
  };

  return (
    <WriteDialog
      maxWidth="xs"
      title="重置密码"
      submitting={submitting}
      onClose={onClose}
      onSubmit={result ? undefined : handleSubmit}
      submitLabel="确认重置"
      submitColor="warning"
    >
      <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {result ? (
          <PasswordResult
            password={result.password}
            label="新密码"
            message={`账号「${account}」的密码已重置成功。`}
            onChange={setResult}
          />
        ) : (
          <>
            <Typography variant="body2" color="text.secondary">
              请输入账号「{account}」的新密码：
            </Typography>
            <PasswordFields
              label="新密码"
              confirmLabel="确认新密码"
              password={newPassword}
              confirmPassword={confirmPassword}
              setPassword={setNewPassword}
              setConfirmPassword={setConfirmPassword}
              disabled={submitting}
            />
            {error && <Alert severity="error">{error}</Alert>}
          </>
        )}
      </Box>
    </WriteDialog>
  );
}
