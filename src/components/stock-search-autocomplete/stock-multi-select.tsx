import type { StockSearchItem } from 'src/api/stock';

import { useMemo, useState } from 'react';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';

import { useStockOptions } from './use-stock-options';
import { StockSearchRetry } from './stock-search-retry';
import { stockItemFromCode } from './stock-search-autocomplete';

import type { StockOptionsLoader } from './use-stock-options';

type Props = {
  value: string[];
  label: string;
  maxItems: number;
  onChange: (next: string[]) => void;
  loadOptions?: StockOptionsLoader;
  showName?: boolean;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
};

export function StockMultiSelect({
  value,
  label,
  maxItems,
  onChange,
  loadOptions,
  showName = false,
  disabled,
  error,
  helperText,
}: Props) {
  const { options, input, loading, search, failed, retry } = useStockOptions(loadOptions);
  const [chosen, setChosen] = useState<StockSearchItem[]>([]);
  const optionLabel = (option: StockSearchItem) =>
    (showName ? [option.name, option.tsCode] : [option.tsCode, option.name])
      .filter(Boolean)
      .join(' ');
  const selected = useMemo(
    () =>
      value.flatMap((code) => {
        const item = chosen.find((stock) => stock.tsCode === code) ?? stockItemFromCode(code);
        return item ? [item] : [];
      }),
    [value, chosen]
  );
  return (
    <Autocomplete<StockSearchItem, true, false, false>
      multiple
      clearOnBlur={false}
      limitTags={3}
      disabled={disabled}
      options={options}
      value={selected}
      inputValue={input}
      loading={loading}
      loadingText="正在搜索…"
      noOptionsText={failed ? '请重试搜索' : input.trim() ? '未找到匹配股票' : '请输入代码或名称'}
      filterOptions={(items) => items}
      filterSelectedOptions
      getOptionKey={(option) => option.tsCode}
      getOptionLabel={optionLabel}
      isOptionEqualToValue={(option, item) => option.tsCode === item.tsCode}
      getOptionDisabled={() => value.length >= maxItems}
      onInputChange={(_, text, reason) => search(reason === 'input' ? text : '')}
      onChange={(_, items) => {
        const unique = [...new Map(items.map((item) => [item.tsCode, item])).values()].slice(
          0,
          maxItems
        );
        setChosen(unique);
        onChange(unique.map((item) => item.tsCode));
      }}
      renderOption={(props, option) => {
        const { key, ...attributes } = props;
        return (
          <Box component="li" key={key} {...attributes}>
            <Box>
              <Typography variant="body2">{optionLabel(option)}</Typography>
              {showName && option.industry && (
                <Typography variant="caption" color="text.secondary">
                  {[option.market, option.industry].filter(Boolean).join(' · ')}
                </Typography>
              )}
            </Box>
          </Box>
        );
      }}
      renderValue={(items, getItemProps) =>
        items.map((item, index) => {
          const { key, ...props } = getItemProps({ index });
          return (
            <Chip
              key={key}
              {...props}
              size="small"
              label={showName && item.name ? item.name : item.tsCode}
            />
          );
        })
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          size="small"
          placeholder={value.length ? undefined : '输入代码或名称搜索'}
          error={error || failed}
          helperText={
            failed ? (
              <StockSearchRetry onRetry={retry} />
            ) : (
              (helperText ??
              `已选 ${value.length}/${maxItems}${value.length >= maxItems ? '，已达上限' : ''}`)
            )
          }
          slotProps={{
            input: {
              ...params.InputProps,
              endAdornment: (
                <>
                  {loading && <CircularProgress size={16} />}
                  {params.InputProps.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  );
}
