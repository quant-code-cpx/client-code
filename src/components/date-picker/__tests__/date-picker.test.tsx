import dayjs from 'dayjs';
import { screen } from '@testing-library/react';

import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';

import { renderWithProviders } from 'src/test/test-utils';

import { DatePicker } from '../date-picker';

it('默认可清除，同时保留调用方传入的文本框与输入样式', async () => {
  const onChange = vi.fn();
  const { user } = renderWithProviders(
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <DatePicker
        label="交易日期"
        value={dayjs('2026-12-11')}
        onChange={onChange}
        slotProps={{
          textField: {
            helperText: '选择交易日',
            slotProps: { input: { sx: { fontWeight: 600 } } },
          },
        }}
      />
    </LocalizationProvider>
  );
  expect(screen.getByText('选择交易日')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /clear/i }));
  expect(onChange).toHaveBeenCalledWith(null, expect.anything());
});

it('支持动态插槽并允许关闭清除按钮', () => {
  renderWithProviders(
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <DatePicker
        label="交易日期"
        value={dayjs('2026-12-11')}
        slotProps={{
          field: () => ({ clearable: false }),
          textField: () => ({ helperText: '必填日期', fullWidth: true }),
        }}
      />
    </LocalizationProvider>
  );
  expect(screen.getByText('必填日期')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /clear/i })).not.toBeInTheDocument();
});
