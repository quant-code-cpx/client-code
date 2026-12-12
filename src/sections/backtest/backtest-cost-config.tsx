import { useState } from 'react';

import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { Iconify } from 'src/components/iconify';

import { COST_PRESETS, getCostPresetId } from './constants';

import type { BacktestRunForm } from './types';
import type { CostPresetId } from './constants';

const fields = [
  { key: 'commissionRate', label: '手续费率', helper: '0.0003 = 万 3' },
  { key: 'stampDutyRate', label: '印花税率', helper: '卖出时收取' },
  { key: 'minCommission', label: '最低手续费（元）', helper: '每笔交易最低费用' },
] as const;

type Field = (typeof fields)[number]['key'];
type Cost = Pick<BacktestRunForm, Field>;

type Props = {
  form: Cost;
  fieldErrors?: Record<string, string>;
  onChange: (updates: Partial<BacktestRunForm>) => void;
  onCostValidChange?: (valid: boolean) => void;
};

function asDraft(cost: Cost) {
  return {
    commissionRate: String(cost.commissionRate),
    stampDutyRate: String(cost.stampDutyRate),
    minCommission: String(cost.minCommission),
  };
}

function isValidCost(value: string) {
  return value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
}

export function BacktestCostConfig({ form, fieldErrors, onChange, onCostValidChange }: Props) {
  const [costMode, setCostMode] = useState<CostPresetId>(() => getCostPresetId(form));
  const [draft, setDraft] = useState(() => asDraft(form));

  const applyPreset = (preset: (typeof COST_PRESETS)[number], restore = false) => {
    setCostMode(preset.id);
    setDraft(asDraft(preset));
    onCostValidChange?.(true);
    onChange({
      commissionRate: preset.commissionRate,
      stampDutyRate: preset.stampDutyRate,
      minCommission: preset.minCommission,
      ...(restore ? { slippageBps: 5 } : {}),
    });
  };

  const handleCostPresetChange = (_: unknown, id: CostPresetId | null) => {
    if (id === 'CUSTOM') setCostMode(id);
    const preset = COST_PRESETS.find((item) => item.id === id);
    if (preset) applyPreset(preset);
  };

  const handleInput = (key: Field, value: string) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
    onCostValidChange?.(fields.every((field) => isValidCost(next[field.key])));
    if (isValidCost(value)) onChange({ [key]: Number(value) });
  };

  return (
    <>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Typography variant="overline" sx={{ color: 'text.secondary', letterSpacing: 0.8 }}>
          交易成本
        </Typography>
        <Button
          size="small"
          startIcon={<Iconify icon="solar:restart-bold" width={16} />}
          onClick={() => applyPreset(COST_PRESETS[0], true)}
        >
          还原默认
        </Button>
      </Stack>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <ToggleButtonGroup
            value={costMode}
            exclusive
            size="small"
            onChange={handleCostPresetChange}
          >
            {COST_PRESETS.map((preset) => (
              <ToggleButton key={preset.id} value={preset.id}>
                {preset.label}
              </ToggleButton>
            ))}
            <ToggleButton value="CUSTOM">自定义</ToggleButton>
          </ToggleButtonGroup>
        </Grid>

        {costMode === 'CUSTOM' ? (
          fields.map(({ key, label, helper }) => {
            const error = isValidCost(draft[key]) ? fieldErrors?.[key] : '请输入非负数';
            return (
              <Grid key={key} size={{ xs: 12, sm: 4 }}>
                <TextField
                  label={label}
                  type="number"
                  fullWidth
                  size="small"
                  value={draft[key]}
                  error={Boolean(error)}
                  helperText={error || helper}
                  slotProps={{ htmlInput: { min: 0, step: 'any' } }}
                  onChange={(event) => handleInput(key, event.target.value)}
                />
              </Grid>
            );
          })
        ) : (
          <Grid size={{ xs: 12 }}>
            <Alert severity="info">
              当前成本档位：手续费 {(form.commissionRate * 10000).toFixed(2)} / 万，印花税{' '}
              {(form.stampDutyRate * 10000).toFixed(2)} / 万，最低手续费 {form.minCommission} 元。
            </Alert>
          </Grid>
        )}
      </Grid>
    </>
  );
}
