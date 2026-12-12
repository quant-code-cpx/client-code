import type { EventSchemaField } from 'src/api/event-study';

import dayjs from 'dayjs';
import { useId, useMemo, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import FormControl from '@mui/material/FormControl';
import ListItemText from '@mui/material/ListItemText';
import OutlinedInput from '@mui/material/OutlinedInput';

import { Iconify } from 'src/components/iconify';

import { OPERATORS_BY_FIELD_TYPE } from './constants';

// ----------------------------------------------------------------------

type ConditionRow = {
  id: string;
  field: string;
  operator: string;
  value: string | number | string[];
};

type Props = {
  schemaFields: EventSchemaField[];
  value: Record<string, unknown>;
  onValidation?: (error: string) => void;
  onChange: (conditions: Record<string, unknown>) => void;
};

function operatorsFor(field?: EventSchemaField) {
  if (!field) return [];
  return OPERATORS_BY_FIELD_TYPE[field.type].filter(
    (op) => !field.operators || field.operators.includes(op.value)
  );
}

function conditionValue(row: ConditionRow, field?: EventSchemaField) {
  if (Array.isArray(row.value)) return row.value;
  const value = String(row.value).trim();
  if (field?.type === 'number' && value) return Number(value);
  if (field?.type === 'string' && row.operator === 'in')
    return value.split(/[,，]/).map((part) => part.trim());
  return value;
}

function validateRows(rows: ConditionRow[], fields: Map<string, EventSchemaField>) {
  const seen = new Set<string>();
  for (const row of rows) {
    const field = fields.get(row.field);
    if (!field || !operatorsFor(field).some((op) => op.value === row.operator))
      return '请重新选择字段和运算符';
    const key = [row.field, row.operator].join(':');
    if (seen.has(key)) return '请合并重复的字段和运算符';
    seen.add(key);
    const value = conditionValue(row, field);
    if (value === '' || (Array.isArray(value) && (!value.length || value.some((v) => !v))))
      return '请填写完整的条件值';
    if (field.type === 'number' && !Number.isFinite(value)) return '请输入有效的数值';
    if (
      field.type === 'date' &&
      (typeof value !== 'string' || dayjs(value).format('YYYYMMDD') !== value)
    )
      return '请按 YYYYMMDD 格式输入有效日期';
  }
  return '';
}

function conditionsToRows(conditions: Record<string, unknown>): ConditionRow[] {
  const rows: ConditionRow[] = [];
  Object.entries(conditions).forEach(([field, ops]) => {
    if (ops == null || typeof ops !== 'object') {
      rows.push({ id: field, field, operator: 'eq', value: String(ops ?? '') });
    } else {
      Object.entries(ops as Record<string, unknown>).forEach(([operator, val]) => {
        rows.push({
          id: `${field}-${operator}-${Math.random()}`,
          field,
          operator,
          value: Array.isArray(val) ? (val as string[]) : val != null ? String(val) : '',
        });
      });
    }
  });
  return rows;
}

export function SignalRuleConditionForm({ schemaFields, value, onChange, onValidation }: Props) {
  const formId = useId();
  const [rows, setRows] = useState<ConditionRow[]>(() =>
    Object.keys(value).length > 0 ? conditionsToRows(value) : []
  );

  const fieldByName = useMemo(() => {
    const m = new Map<string, EventSchemaField>();
    schemaFields.forEach((f) => m.set(f.name, f));
    return m;
  }, [schemaFields]);

  const error = validateRows(rows, fieldByName);
  useEffect(() => {
    onValidation?.(error);
  }, [error, onValidation]);

  const updateRows = (newRows: ConditionRow[]) => {
    setRows(newRows);
    const conditions: Record<string, Record<string, unknown>> = {};
    for (const row of newRows) {
      conditions[row.field] ??= {};
      conditions[row.field][row.operator] = conditionValue(row, fieldByName.get(row.field));
    }
    onChange(conditions);
  };

  const addRow = () => {
    const first = schemaFields[0];
    updateRows([
      ...rows,
      {
        id: `r-${Date.now()}-${Math.random()}`,
        field: first?.name ?? '',
        operator: operatorsFor(first)[0]?.value ?? '',
        value: '',
      },
    ]);
  };

  const removeRow = (id: string) => {
    updateRows(rows.filter((r) => r.id !== id));
  };

  const updateRow = (id: string, patch: Partial<ConditionRow>) => {
    updateRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        条件配置（至少添加一条，多条件 AND 关系）
      </Typography>

      <Stack spacing={1.5}>
        {rows.map((row, index) => {
          const labelId = formId + '-' + index;
          const f = fieldByName.get(row.field);
          const ops = operatorsFor(f);
          return (
            <Stack key={row.id} direction="row" spacing={1} alignItems="center">
              <FormControl size="small" sx={{ flex: 2, minWidth: 140 }}>
                <InputLabel id={labelId + '-field'}>字段</InputLabel>
                <Select
                  labelId={labelId + '-field'}
                  value={row.field}
                  label="字段"
                  onChange={(e) => {
                    const newField = e.target.value;
                    updateRow(row.id, {
                      field: newField,
                      operator: operatorsFor(fieldByName.get(newField))[0]?.value ?? '',
                      value: '',
                    });
                  }}
                >
                  {schemaFields.map((s) => (
                    <MenuItem key={s.name} value={s.name}>
                      {s.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <FormControl size="small" sx={{ flex: 1, minWidth: 90 }}>
                <InputLabel id={labelId + '-operator'}>运算符</InputLabel>
                <Select
                  labelId={labelId + '-operator'}
                  value={row.operator}
                  label="运算符"
                  onChange={(e) => updateRow(row.id, { operator: e.target.value, value: '' })}
                >
                  {ops.map((op) => (
                    <MenuItem key={op.value} value={op.value}>
                      {op.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              {/* 值输入 */}
              <Box sx={{ flex: 2, minWidth: 160 }}>
                {f?.type === 'enum' && row.operator === 'in' ? (
                  <FormControl fullWidth size="small">
                    <InputLabel id={labelId + '-value'}>值</InputLabel>
                    <Select
                      labelId={labelId + '-value'}
                      multiple
                      label="值"
                      value={Array.isArray(row.value) ? (row.value as string[]) : []}
                      onChange={(e) =>
                        updateRow(row.id, {
                          value:
                            typeof e.target.value === 'string'
                              ? e.target.value.split(',')
                              : (e.target.value as string[]),
                        })
                      }
                      input={<OutlinedInput label="值" />}
                      renderValue={(selected) => (selected as string[]).join(', ')}
                    >
                      {(f.enumValues ?? []).map((opt) => (
                        <MenuItem key={String(opt.value)} value={String(opt.value)}>
                          <Checkbox
                            checked={
                              Array.isArray(row.value) &&
                              (row.value as string[]).includes(String(opt.value))
                            }
                          />
                          <ListItemText primary={opt.label} />
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                ) : f?.type === 'enum' ? (
                  <FormControl fullWidth size="small">
                    <InputLabel id={labelId + '-value'}>值</InputLabel>
                    <Select
                      labelId={labelId + '-value'}
                      value={typeof row.value === 'string' ? row.value : ''}
                      label="值"
                      onChange={(e) => updateRow(row.id, { value: e.target.value })}
                    >
                      {(f.enumValues ?? []).map((opt) => (
                        <MenuItem key={String(opt.value)} value={String(opt.value)}>
                          {opt.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                ) : (
                  <TextField
                    fullWidth
                    size="small"
                    label="值"
                    type={f?.type === 'number' ? 'number' : 'text'}
                    helperText={
                      f?.type === 'date'
                        ? 'YYYYMMDD'
                        : row.operator === 'in'
                          ? '多个值用逗号分隔'
                          : undefined
                    }
                    value={Array.isArray(row.value) ? row.value.join(', ') : row.value}
                    onChange={(e) => updateRow(row.id, { value: e.target.value })}
                  />
                )}
              </Box>

              <Tooltip title="移除条件">
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => removeRow(row.id)}
                  aria-label="移除条件"
                >
                  <Iconify icon="solar:trash-bin-trash-bold" width={18} />
                </IconButton>
              </Tooltip>
            </Stack>
          );
        })}
      </Stack>

      <Button
        size="small"
        startIcon={<Iconify icon="solar:add-circle-bold" />}
        onClick={addRow}
        disabled={schemaFields.length === 0}
        sx={{ mt: 1.5 }}
      >
        添加条件
      </Button>
    </Box>
  );
}
