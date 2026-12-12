import dayjs from 'dayjs';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import FormControl from '@mui/material/FormControl';

import { Iconify } from 'src/components/iconify';
import { DatePicker } from 'src/components/date-picker';

import { UNIVERSE_OPTIONS } from './screening-constants';

// ----------------------------------------------------------------------

type ScreeningQueryBarProps = {
  tradeDate: string; // YYYYMMDD
  universe: string;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  factorOptions: { name: string; label: string }[];
  loading: boolean;
  isStale: boolean;
  onChange: (
    patch: Partial<{
      tradeDate: string;
      universe: string;
      sortBy: string;
      sortOrder: 'asc' | 'desc';
    }>
  ) => void;
  onRun: () => void;
  onReset: () => void;
};

export function ScreeningQueryBar({
  tradeDate,
  universe,
  sortBy,
  sortOrder,
  factorOptions,
  loading,
  isStale,
  onChange,
  onRun,
  onReset,
}: ScreeningQueryBarProps) {
  const dateValue = tradeDate ? dayjs(tradeDate, 'YYYYMMDD') : null;

  return (
    <Card
      sx={{
        mb: 3,
        position: 'sticky',
        top: 'var(--layout-header-desktop-height)',
        zIndex: 5,
        backdropFilter: 'blur(6px)',
      }}
    >
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={2} useFlexGap flexWrap="wrap" alignItems="center">
            <DatePicker
              label="选股日期"
              value={dateValue}
              onChange={(v) => onChange({ tradeDate: v?.format('YYYYMMDD') ?? '' })}
              maxDate={dayjs()}
            />

            <FormControl size="small" sx={{ minWidth: 160 }}>
              <InputLabel shrink id="screening-universe">
                股票池
              </InputLabel>
              <Select
                labelId="screening-universe"
                displayEmpty
                label="股票池"
                value={universe}
                onChange={(e) => onChange({ universe: e.target.value })}
              >
                {!UNIVERSE_OPTIONS.some((v) => v.value === universe) && (
                  <MenuItem disabled value={universe}>
                    不支持此股票池
                  </MenuItem>
                )}
                {UNIVERSE_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value || 'all'} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 160 }} disabled={factorOptions.length === 0}>
              <InputLabel shrink id="screening-sort">
                排序因子
              </InputLabel>
              <Select
                displayEmpty
                labelId="screening-sort"
                label="排序因子"
                value={sortBy}
                onChange={(e) => onChange({ sortBy: e.target.value })}
              >
                <MenuItem value="">无</MenuItem>
                {factorOptions.map((opt) => (
                  <MenuItem key={opt.name} value={opt.name}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 120 }}>
              <InputLabel id="screening-order">排序方向</InputLabel>
              <Select
                labelId="screening-order"
                label="排序方向"
                disabled={!sortBy}
                value={sortOrder}
                onChange={(e) => onChange({ sortOrder: e.target.value as 'asc' | 'desc' })}
              >
                <MenuItem value="desc">降序</MenuItem>
                <MenuItem value="asc">升序</MenuItem>
              </Select>
            </FormControl>
          </Stack>
          <Stack direction="row" spacing={2} alignItems="center" justifyContent="space-between">
            <Typography variant="body2" color="text.secondary">
              仅按因子条件筛选，未剔除 ST、停牌、北交所或新上市股票。
            </Typography>
            <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
              <Button variant="outlined" onClick={onReset} disabled={loading}>
                重置
              </Button>
              <Button
                variant="contained"
                size="medium"
                startIcon={<Iconify icon="solar:play-bold" width={18} />}
                onClick={onRun}
                disabled={loading}
                color={isStale ? 'warning' : 'primary'}
              >
                {loading ? '运行中…' : isStale ? '条件已变更，重新运行' : '运行选股'}
              </Button>
            </Stack>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
