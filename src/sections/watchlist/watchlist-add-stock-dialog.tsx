import { WatchlistStockForm } from './watchlist-stock-form';

type WatchlistAddStockDialogProps = {
  open: boolean;
  watchlistId: number;
  onClose: () => void;
  onSuccess: () => void;
};

export function WatchlistAddStockDialog({
  open,
  watchlistId,
  onClose,
  onSuccess,
}: WatchlistAddStockDialogProps) {
  if (!open) return null;
  return (
    <WatchlistStockForm
      key={watchlistId}
      watchlistId={watchlistId}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}
