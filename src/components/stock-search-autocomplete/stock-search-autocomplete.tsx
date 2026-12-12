import type { SxProps } from '@mui/material/styles';
import type { StockSearchItem } from 'src/api/stock';
import type { AutocompleteInputChangeReason } from '@mui/material/Autocomplete';

import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';

import { useStockOptions } from './use-stock-options';
import { StockSearchRetry } from './stock-search-retry';

// ----------------------------------------------------------------------

/** Create a minimal StockSearchItem from just a tsCode string (for controlled value hydration). */
export function stockItemFromCode(tsCode: string | null | undefined): StockSearchItem | null {
  if (!tsCode) return null;
  return { tsCode, symbol: '', name: '', market: null, industry: null, listStatus: null };
}

const getStockOptionLabel = (option: StockSearchItem): string =>
  [option.tsCode, option.name].filter(Boolean).join(' ');

type Props = {
  onChange: (item: StockSearchItem | null) => void;
  value?: StockSearchItem | null;
  label?: string;
  placeholder?: string;
  fullWidth?: boolean;
  disabled?: boolean;
  sx?: SxProps;
};

export function StockSearchAutocomplete({
  onChange,
  value = null,
  label,
  placeholder = '输入股票代码或名称...',
  fullWidth = false,
  disabled = false,
  sx,
}: Props) {
  const { input: inputValue, options, loading, search, failed, retry } = useStockOptions();
  const handleInputChange = (
    _: React.SyntheticEvent,
    newInput: string,
    reason: AutocompleteInputChangeReason
  ) => {
    const query = reason === 'input' ? newInput : '';
    search(query);
    if (query && value) onChange(null);
  };

  return (
    <Autocomplete
      value={value}
      inputValue={value ? getStockOptionLabel(value) : inputValue}
      clearOnBlur={false}
      onInputChange={handleInputChange}
      onChange={(_, newValue) => onChange(newValue)}
      options={options}
      loading={loading}
      noOptionsText={
        failed ? '请重试搜索' : inputValue.trim() ? '未找到匹配股票' : '请输入代码或名称'
      }
      loadingText="正在搜索…"
      getOptionKey={(item) => item.tsCode}
      disabled={disabled}
      filterOptions={(x) => x}
      getOptionLabel={getStockOptionLabel}
      isOptionEqualToValue={(option, val) => option.tsCode === val.tsCode}
      fullWidth={fullWidth}
      sx={sx}
      renderInput={(params) => (
        <TextField
          {...params}
          size="small"
          label={label}
          error={failed}
          helperText={failed ? <StockSearchRetry onRetry={retry} /> : undefined}
          placeholder={placeholder}
          slotProps={{
            input: {
              ...params.InputProps,
              endAdornment: (
                <>
                  {loading ? <CircularProgress size={16} /> : null}
                  {params.InputProps.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
      renderOption={(props, option) => (
        <Box component="li" {...props} key={option.tsCode} aria-label={getStockOptionLabel(option)}>
          <Box sx={{ display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <Typography variant="body2" fontWeight={500}>
                {option.name}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: 'text.secondary', fontFamily: 'monospace' }}
              >
                {option.tsCode}
              </Typography>
            </Box>
            {option.industry && (
              <Typography variant="caption" color="text.secondary">
                {option.market ?? ''} · {option.industry}
              </Typography>
            )}
          </Box>
        </Box>
      )}
    />
  );
}
