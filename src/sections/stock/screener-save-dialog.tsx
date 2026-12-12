import type { SavedScreenerStrategy } from 'src/api/screener';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import TextField from '@mui/material/TextField';

import { WriteDialog, useDialogSubmission } from 'src/components/write-dialog';

type ScreenerSaveDialogProps = {
  onClose: () => void;
  onSave: (name: string, description?: string) => Promise<SavedScreenerStrategy>;
  onSaved: (saved: SavedScreenerStrategy) => void;
  defaultName?: string;
  defaultDescription?: string;
};

export function ScreenerSaveDialog({
  onClose,
  onSave,
  onSaved,
  defaultName = '',
  defaultDescription = '',
}: ScreenerSaveDialogProps) {
  const [name, setName] = useState(defaultName);
  const [description, setDescription] = useState(defaultDescription);
  const [nameError, setNameError] = useState('');
  const { submit, submitting, error } = useDialogSubmission();

  const handleSave = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('策略名称不能为空');
      return;
    }
    if (trimmedName.length > 50) {
      setNameError('策略名称不超过 50 个字符');
      return;
    }
    setNameError('');
    void submit(
      () => onSave(trimmedName, description.trim() || undefined),
      onSaved,
      '保存策略失败'
    );
  };

  return (
    <WriteDialog
      title={defaultName ? '更新策略' : '保存选股策略'}
      maxWidth="xs"
      onClose={onClose}
      onSubmit={handleSave}
      submitLabel="保存"
      submitting={submitting}
    >
      <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField
          label="策略名称"
          disabled={submitting}
          size="small"
          fullWidth
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (nameError) setNameError('');
          }}
          error={Boolean(nameError)}
          helperText={nameError || `${name.length}/50`}
          slotProps={{ htmlInput: { maxLength: 50 } }}
          required
        />

        <TextField
          label="描述（可选）"
          disabled={submitting}
          size="small"
          fullWidth
          multiline
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          helperText={`${description.length}/200`}
          slotProps={{ htmlInput: { maxLength: 200 } }}
        />
      </Box>
    </WriteDialog>
  );
}
