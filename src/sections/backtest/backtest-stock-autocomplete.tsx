import { stockApi } from 'src/api/stock';

import { StockMultiSelect } from 'src/components/stock-search-autocomplete';

type BacktestStockAutocompleteProps = {
  value: string[];
  label?: string;
  maxItems?: number;
  error?: boolean;
  helperText?: string;
  disabled?: boolean;
  onChange: (next: string[]) => void;
};

// 历史股票池保留列表接口的标的范围，不能限定为当前上市股票。
const loadOptions = (keyword: string) => stockApi.list({ keyword, pageSize: 20 });

export function BacktestStockAutocomplete({
  label = '股票池',
  maxItems = 100,
  ...props
}: BacktestStockAutocompleteProps) {
  return (
    <StockMultiSelect {...props} label={label} maxItems={maxItems} loadOptions={loadOptions} />
  );
}
