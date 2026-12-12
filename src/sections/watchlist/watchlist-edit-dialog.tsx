import type { Watchlist, WatchlistOverviewItem } from 'src/api/watchlist';

import { WatchlistGroupForm } from './watchlist-group-form';

type WatchlistEditDialogProps = {
  open: boolean;
  watchlist: Watchlist | WatchlistOverviewItem | null;
  onClose: () => void;
  onSuccess: (updated: Watchlist) => void;
};

export function WatchlistEditDialog({
  open,
  watchlist,
  onClose,
  onSuccess,
}: WatchlistEditDialogProps) {
  if (!open || !watchlist) return null;
  return (
    <WatchlistGroupForm
      key={watchlist.id}
      watchlist={watchlist}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}
