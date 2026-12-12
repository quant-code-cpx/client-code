import type { Watchlist, WatchlistOverviewItem } from 'src/api/watchlist';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import FormControlLabel from '@mui/material/FormControlLabel';

import { createWatchlist, updateWatchlist } from 'src/api/watchlist';

import { WriteDialog, useDialogSubmission } from 'src/components/write-dialog';

type Props = {
  watchlist?: Watchlist | WatchlistOverviewItem;
  onClose: () => void;
  onSuccess: (result: Watchlist) => void;
};

const NAME_LIMIT = 50;
const DESCRIPTION_LIMIT = 200;

export function WatchlistGroupForm({ watchlist, onClose, onSuccess }: Props) {
  const [name, setName] = useState(watchlist?.name ?? '');
  const [description, setDescription] = useState(watchlist?.description ?? '');
  const [isDefault, setIsDefault] = useState(watchlist?.isDefault ?? false);
  const { submit, submitting, error, setError } = useDialogSubmission();

  const handleSubmit = () => {
    if (!name.trim()) {
      setError('请输入自选组名称');
      return;
    }
    if (watchlist && (!Number.isSafeInteger(watchlist.id) || watchlist.id <= 0)) {
      setError('自选组标识无效，请刷新后重试');
      return;
    }

    const fields = { name: name.trim(), isDefault };
    const text = description.trim();
    void submit(
      () =>
        watchlist
          ? updateWatchlist({ id: watchlist.id, ...fields, description: text || null })
          : createWatchlist({ ...fields, ...(text && { description: text }) }),
      (result) => {
        onClose();
        onSuccess(result);
      }
    );
  };

  return (
    <WriteDialog
      title={watchlist ? '编辑自选组' : '新建自选组'}
      maxWidth="sm"
      submitting={submitting}
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel={watchlist ? '保存' : '创建'}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField
          label="名称"
          required
          autoFocus
          value={name}
          onChange={(e) => setName(Array.from(e.target.value).slice(0, NAME_LIMIT).join(''))}
          helperText={`${Array.from(name).length}/${NAME_LIMIT}`}
          disabled={submitting}
        />
        <TextField
          label="描述"
          multiline
          rows={3}
          value={description}
          onChange={(e) =>
            setDescription(Array.from(e.target.value).slice(0, DESCRIPTION_LIMIT).join(''))
          }
          helperText={`${Array.from(description).length}/${DESCRIPTION_LIMIT}`}
          disabled={submitting}
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              disabled={submitting}
            />
          }
          label="设为默认自选组"
        />
      </Box>
    </WriteDialog>
  );
}
