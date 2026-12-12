import Button from '@mui/material/Button';

export function StockSearchRetry({ onRetry }: { onRetry: () => void }) {
  return (
    <span role="status">
      股票搜索失败
      <Button size="small" onMouseDown={(e) => e.preventDefault()} onClick={onRetry}>
        重试
      </Button>
    </span>
  );
}
