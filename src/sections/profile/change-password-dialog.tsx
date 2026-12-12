import { useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import InputAdornment from '@mui/material/InputAdornment';

import { useAuth } from 'src/auth';
import { userManageApi } from 'src/api/user-manage';

import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------

interface ChangePasswordDialogProps {
  open: boolean;
  required?: boolean;
  onClose: () => void;
}

export function ChangePasswordDialog({
  open,
  onClose,
  required = false,
}: ChangePasswordDialogProps) {
  const { signOut } = useAuth();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (open) {
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setError('');
      setShowOld(false);
      setShowNew(false);
      setShowConfirm(false);
    }
  }, [open]);

  const handleSubmit = async () => {
    if (!oldPassword) {
      setError('请输入旧密码');
      return;
    }
    if (newPassword.length < 8) {
      setError('新密码至少 8 位');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await userManageApi.changePassword({ oldPassword, newPassword });
      void signOut('password-changed');
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={required || submitting ? undefined : onClose}
      maxWidth="xs"
      fullWidth
    >
      <DialogTitle>{required ? '请先修改密码' : '修改密码'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <Alert severity="info">
            {required ? '首次登录或密码重置后，需要先修改密码。' : ''}
            修改完成后请使用新密码重新登录。
          </Alert>
          {error && <Alert severity="error">{error}</Alert>}

          <TextField
            label="旧密码"
            autoComplete="current-password"
            type={showOld ? 'text' : 'password'}
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
            fullWidth
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <Tooltip title={showOld ? '隐藏密码' : '显示密码'}>
                      <IconButton
                        aria-label={showOld ? '隐藏密码' : '显示密码'}
                        onClick={() => setShowOld(!showOld)}
                        edge="end"
                      >
                        <Iconify icon={showOld ? 'solar:eye-bold' : 'solar:eye-closed-bold'} />
                      </IconButton>
                    </Tooltip>
                  </InputAdornment>
                ),
              },
            }}
          />

          <TextField
            label="新密码"
            autoComplete="new-password"
            type={showNew ? 'text' : 'password'}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            helperText="至少 8 位"
            fullWidth
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <Tooltip title={showNew ? '隐藏密码' : '显示密码'}>
                      <IconButton
                        aria-label={showNew ? '隐藏密码' : '显示密码'}
                        onClick={() => setShowNew(!showNew)}
                        edge="end"
                      >
                        <Iconify icon={showNew ? 'solar:eye-bold' : 'solar:eye-closed-bold'} />
                      </IconButton>
                    </Tooltip>
                  </InputAdornment>
                ),
              },
            }}
          />

          <TextField
            label="确认密码"
            autoComplete="new-password"
            type={showConfirm ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            fullWidth
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <Tooltip title={showConfirm ? '隐藏密码' : '显示密码'}>
                      <IconButton
                        aria-label={showConfirm ? '隐藏密码' : '显示密码'}
                        onClick={() => setShowConfirm(!showConfirm)}
                        edge="end"
                      >
                        <Iconify icon={showConfirm ? 'solar:eye-bold' : 'solar:eye-closed-bold'} />
                      </IconButton>
                    </Tooltip>
                  </InputAdornment>
                ),
              },
            }}
          />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button color="inherit" onClick={onClose} disabled={submitting}>
          {required ? '退出登录' : '取消'}
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting}
          loading={submitting}
        >
          确认修改
        </Button>
      </DialogActions>
    </Dialog>
  );
}
