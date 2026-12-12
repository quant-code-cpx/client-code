import type { Theme, SxProps } from '@mui/material/styles';
import type { DatePickerProps, DatePickerSlotProps } from '@mui/x-date-pickers/DatePicker';

import { DatePicker as MuiDatePicker } from '@mui/x-date-pickers/DatePicker';

// ----------------------------------------------------------------------

const DEFAULT_FORMAT = 'YYYY-MM-DD';

const defaultDatePickerSx: SxProps<Theme> = {
  width: { xs: 1, sm: 200 },
  flexShrink: 0,
};

const defaultInputSx: SxProps<Theme> = {
  width: 1,
  minWidth: 0,
  '& .MuiPickersInputBase-sectionsContainer': {
    width: 'auto',
    minWidth: 0,
  },
};

function mergeSx(base?: SxProps<Theme>, override?: SxProps<Theme>): SxProps<Theme> {
  return [base, override].flat().filter(Boolean) as SxProps<Theme>;
}

function hasTextFieldLayoutSx(sx: SxProps<Theme> | undefined) {
  if (!sx || typeof sx === 'function' || Array.isArray(sx)) return Boolean(sx);

  return 'width' in sx || 'minWidth' in sx || 'maxWidth' in sx;
}

function hasTextFieldLayoutProps(props: DatePickerSlotProps['textField']) {
  if (typeof props === 'function') return true;

  return props?.fullWidth === true || hasTextFieldLayoutSx(props?.sx);
}

export function DatePicker({ format, sx, slotProps, ...other }: DatePickerProps) {
  const sxDefaults = hasTextFieldLayoutProps(slotProps?.textField)
    ? { flexShrink: 0 }
    : defaultDatePickerSx;

  const mergedSlotProps: DatePickerSlotProps = {
    ...slotProps,
    field: (ownerState) => {
      const field = slotProps?.field;
      return { clearable: true, ...(typeof field === 'function' ? field(ownerState) : field) };
    },
    textField: (ownerState) => {
      const textField = slotProps?.textField;
      const props = typeof textField === 'function' ? textField(ownerState) : textField;
      const input = props?.slotProps?.input;
      return {
        size: 'small',
        ...props,
        slotProps: {
          ...props?.slotProps,
          input: {
            ...input,
            sx: mergeSx(defaultInputSx, input?.sx),
          },
        },
      };
    },
  };

  return (
    <MuiDatePicker
      format={format ?? DEFAULT_FORMAT}
      slotProps={mergedSlotProps}
      sx={mergeSx(sxDefaults, sx)}
      {...other}
    />
  );
}
