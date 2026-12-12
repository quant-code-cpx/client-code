import type { SignalActivationItem } from 'src/api/signal';

import { varAlpha } from 'minimal-shared/utils';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Tooltip from '@mui/material/Tooltip';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';

import { fmtTradeDate } from 'src/utils/format-time';

import { Label } from 'src/components/label';
import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------

type Props = {
  activation: SignalActivationItem;
  selected: boolean;
  onClick: () => void;
};

export function SignalActivationCard({ activation, selected, onClick }: Props) {
  const theme = useTheme();
  const disabled = !activation.isActive;
  const colorChannel = disabled
    ? theme.vars.palette.text.disabledChannel
    : theme.vars.palette.success.mainChannel;

  return (
    <Tooltip title={disabled ? '已停用，点击前往策略详情重新激活' : ''}>
      <Card
        onClick={onClick}
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        aria-label={`查看策略 ${activation.strategyName} 信号`}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          onClick();
        }}
        sx={{
          p: 2.5,
          position: 'relative',
          cursor: 'pointer',
          opacity: disabled ? 0.6 : 1,
          border: `2px solid ${selected ? theme.vars.palette.primary.main : 'transparent'}`,
          transition: 'border-color 0.2s, background 0.2s',
          overflow: 'hidden',
          '&:hover': {
            borderColor: disabled ? 'transparent' : theme.vars.palette.primary.light,
          },
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.main',
            outlineOffset: 2,
          },
          '&::before': {
            content: '""',
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: 3,
            bgcolor: varAlpha(colorChannel, 0.8),
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            mb: 1.5,
            pl: 0.5,
          }}
        >
          <Typography variant="subtitle2" noWrap sx={{ maxWidth: 160 }}>
            {activation.strategyName}
          </Typography>

          <Label color={disabled ? 'default' : 'success'} variant="soft">
            {disabled ? '已停用' : '已激活'}
          </Label>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, pl: 0.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Iconify icon="solar:pulse-2-bold-duotone" width={14} sx={{ color: 'text.disabled' }} />
            <Typography variant="caption" color="text.secondary">
              最近信号 {activation.lastSignalDate ? fmtTradeDate(activation.lastSignalDate) : '—'}
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Iconify icon="solar:cart-3-bold" width={14} sx={{ color: 'text.disabled' }} />
            <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: 200 }}>
              {activation.portfolioId ? '已关联组合' : '未关联组合'}
            </Typography>
          </Box>
        </Box>
      </Card>
    </Tooltip>
  );
}
