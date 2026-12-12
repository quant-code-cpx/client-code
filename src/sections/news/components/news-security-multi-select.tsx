import { StockMultiSelect } from 'src/components/stock-search-autocomplete';

export type NewsSecurityMultiSelectProps = {
  value: string[];
  error?: string;
  onChange: (securityCodes: string[]) => void;
};

export function NewsSecurityMultiSelect({ value, error, onChange }: NewsSecurityMultiSelectProps) {
  return (
    <StockMultiSelect
      label="证券代码"
      value={value}
      maxItems={20}
      showName
      error={Boolean(error)}
      helperText={error}
      onChange={onChange}
    />
  );
}
