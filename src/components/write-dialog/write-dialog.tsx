import type { ReactNode } from 'react';
import type { ButtonProps } from '@mui/material/Button';
import type { DialogProps } from '@mui/material/Dialog';

import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';

type WriteDialogProps = {
  children: ReactNode;
  title: string;
  maxWidth: DialogProps['maxWidth'];
  submitting: boolean;
  onClose: () => void;
  submitLabel?: string;
  onSubmit?: () => void;
  submitColor?: ButtonProps['color'];
  submitDisabled?: boolean;
};

/** 仅在打开时挂载，写入期间统一禁止 Esc、遮罩和取消按钮关闭。 */
export function WriteDialog({
  children,
  title,
  maxWidth,
  submitting,
  onClose,
  submitLabel,
  onSubmit,
  submitColor,
  submitDisabled,
}: WriteDialogProps) {
  const dismiss = submitting ? undefined : onClose;
  return (
    <Dialog open onClose={dismiss} fullWidth maxWidth={maxWidth}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>{children}</DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={dismiss} disabled={submitting}>
          {onSubmit ? '取消' : '关闭'}
        </Button>
        {onSubmit && (
          <Button
            variant="contained"
            color={submitColor}
            onClick={onSubmit}
            disabled={submitDisabled}
            loading={submitting}
          >
            {submitLabel}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
