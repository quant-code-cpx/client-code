import { useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';

import { Iconify } from 'src/components/iconify';

/** null 表示录入，清除后保留成功状态，避免重新挂载密码输入框。 */
export type PasswordOutcome = { password: string | null } | null;

type Props = {
  password: string | null;
  label: string;
  message: string;
  autoClearSeconds?: number;
  onChange: (result: PasswordOutcome) => void;
};

export function PasswordResult({ password, label, message, autoClearSeconds, onChange }: Props) {
  const [seconds, setSeconds] = useState(autoClearSeconds);
  const [copyFailed, setCopyFailed] = useState(false);

  useEffect(() => {
    if (!password || !autoClearSeconds) return undefined;
    const deadline = Date.now() + autoClearSeconds * 1000;
    const tick = () => {
      const remaining = Math.ceil((deadline - Date.now()) / 1000);
      if (remaining <= 0) onChange({ password: null });
      else setSeconds(remaining);
    };
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [password, autoClearSeconds, onChange]);

  if (!password) {
    return (
      <Alert severity="success">
        {message}
        {label}已清除。
      </Alert>
    );
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  };

  return (
    <Stack spacing={1.5}>
      <Alert severity="success">
        {message}
        {label}仅本次可见，请通过安全渠道告知用户。
      </Alert>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          bgcolor: 'action.hover',
          borderRadius: 1,
          px: 2,
          py: 1.5,
        }}
      >
        <Typography
          variant="body1"
          sx={{ fontFamily: 'monospace', flexGrow: 1, fontWeight: 700, overflowWrap: 'anywhere' }}
        >
          {password}
        </Typography>
        <Tooltip title="复制密码">
          <IconButton size="small" onClick={copy} aria-label={`复制${label}`}>
            <Iconify icon="solar:copy-bold" width={18} />
          </IconButton>
        </Tooltip>
      </Box>
      {copyFailed && <Alert severity="warning">复制失败，请手动复制密码。</Alert>}
      <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
        <Typography variant="caption" color="text.secondary">
          {seconds ? `${seconds}s 后自动清除，` : ''}关闭后将无法再次查看
        </Typography>
        <Button size="small" color="warning" onClick={() => onChange({ password: null })}>
          立即清除
        </Button>
      </Stack>
    </Stack>
  );
}
