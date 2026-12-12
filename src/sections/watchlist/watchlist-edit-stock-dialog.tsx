import type { WatchlistStock } from 'src/api/watchlist';

import { WatchlistStockForm } from './watchlist-stock-form';

type WatchlistEditStockDialogProps = {
  open: boolean;
  stock: WatchlistStock | null;
  watchlistId: number;
  onClose: () => void;
  onSuccess: (updated: WatchlistStock) => void;
};

export function WatchlistEditStockDialog({
  open,
  stock,
  watchlistId,
  onClose,
  onSuccess,
}: WatchlistEditStockDialogProps) {
  if (!open || !stock) return null;
  return (
    <WatchlistStockForm
      key={[watchlistId, stock.id].join(':')}
      stock={stock}
      watchlistId={watchlistId}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}
