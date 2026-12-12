import type { Watchlist } from 'src/api/watchlist';

import { WatchlistGroupForm } from './watchlist-group-form';

type WatchlistCreateDialogProps = {
  open: boolean;
  onClose: () => void;
  onSuccess: (watchlist: Watchlist) => void;
};

export function WatchlistCreateDialog({ open, onClose, onSuccess }: WatchlistCreateDialogProps) {
  if (!open) return null;
  return <WatchlistGroupForm onClose={onClose} onSuccess={onSuccess} />;
}
