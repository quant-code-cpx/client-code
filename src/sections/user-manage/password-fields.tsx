import { useState } from 'react';

import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';

import { Iconify } from 'src/components/iconify';

import { generateStrongPassword } from './user-manage-utils';

type Props = {
  label: string;
  confirmLabel: string;
  password: string;
  confirmPassword: string;
  setPassword: (value: string) => void;
  setConfirmPassword: (value: string) => void;
  disabled: boolean;
};

/** 成功后卸载，自动销毁两个可见性开关。 */
export function PasswordFields({
  label,
  confirmLabel,
  password,
  confirmPassword,
  setPassword,
  setConfirmPassword,
  disabled,
}: Props) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const generate = () => {
    const value = generateStrongPassword();
    setPassword(value);
    setConfirmPassword(value);
    setShowPassword(true);
    setShowConfirm(true);
  };

  const input = (
    title: string,
    value: string,
    setValue: (next: string) => void,
    visible: boolean,
    toggle: () => void
  ) => {
    const action = `${visible ? '隐藏' : '显示'}${title}`;
    return (
      <TextField
        label={title}
        type={visible && !disabled ? 'text' : 'password'}
        autoComplete="new-password"
        value={value}
        disabled={disabled}
        required
        onChange={(e) => setValue(e.target.value)}
        slotProps={{
          inputLabel: { shrink: true },
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <Tooltip title={action}>
                  <IconButton
                    size="small"
                    edge="end"
                    onClick={toggle}
                    aria-label={action}
                    disabled={disabled}
                  >
                    <Iconify
                      icon={visible ? 'solar:eye-closed-bold' : 'solar:eye-bold'}
                      width={20}
                    />
                  </IconButton>
                </Tooltip>
              </InputAdornment>
            ),
          },
        }}
      />
    );
  };

  return (
    <>
      <Button
        variant="outlined"
        onClick={generate}
        disabled={disabled}
        startIcon={<Iconify icon="solar:shield-keyhole-bold-duotone" />}
      >
        随机生成强密码
      </Button>
      {input(label, password, setPassword, showPassword, () => setShowPassword((v) => !v))}
      {input(confirmLabel, confirmPassword, setConfirmPassword, showConfirm, () =>
        setShowConfirm((v) => !v)
      )}
    </>
  );
}
