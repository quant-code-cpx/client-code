import { useRef, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import TextField from '@mui/material/TextField';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { useAuth } from 'src/auth';
import { userManageApi, profileChanges } from 'src/api/user-manage';

// ----------------------------------------------------------------------

interface ProfileEditDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ProfileEditDialog({ open, onClose }: ProfileEditDialogProps) {
  const { userProfile, loadProfile } = useAuth();

  const initialProfile = useRef<typeof userProfile>(null);
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [wechat, setWechat] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!open) {
      initialProfile.current = null;
      return;
    }
    // 资料重拉会生成新对象。同一用户在编辑过程中不覆盖输入或清除保存结果。
    if (userProfile && userProfile.id !== initialProfile.current?.id) {
      initialProfile.current = userProfile;
      setNickname(userProfile.nickname || '');
      setEmail(userProfile.email || '');
      setWechat(userProfile.wechat || '');
      setError('');
      setSuccess(false);
    }
  }, [open, userProfile]);

  useEffect(() => {
    if (!success || !open) return undefined;
    const timer = setTimeout(onClose, 1200);
    return () => clearTimeout(timer);
  }, [open, success, onClose]);

  const handleSubmit = async () => {
    setSubmitting(true);
    setError('');
    try {
      if (!initialProfile.current) return;
      await userManageApi.updateProfile(
        profileChanges(initialProfile.current, { nickname, email, wechat })
      );
      await loadProfile();
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !submitting && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle>修改资料</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          {success && <Alert severity="success">资料已更新</Alert>}
          {error && <Alert severity="error">{error}</Alert>}

          <TextField
            label="昵称"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            fullWidth
            slotProps={{ htmlInput: { maxLength: 64 } }}
          />

          <TextField
            label="邮箱"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            fullWidth
            slotProps={{ htmlInput: { maxLength: 128 } }}
          />

          <TextField
            label="微信号"
            value={wechat}
            onChange={(e) => setWechat(e.target.value)}
            fullWidth
            slotProps={{ htmlInput: { maxLength: 64 } }}
          />

          <Box sx={{ typography: 'caption', color: 'text.secondary' }}>
            昵称留空保留原值，清空邮箱或微信号将移除对应联系方式。
          </Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button color="inherit" onClick={onClose} disabled={submitting}>
          取消
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting || success}
          loading={submitting}
        >
          保存
        </Button>
      </DialogActions>
    </Dialog>
  );
}
