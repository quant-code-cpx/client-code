import { useState } from 'react';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';

import { validateNoteTags } from './note-validation';

// ----------------------------------------------------------------------

type Props = {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
};

export function ResearchNoteTagInput({
  tags,
  onChange,
  placeholder = '输入标签后按回车添加',
  disabled = false,
}: Props) {
  const [inputValue, setInputValue] = useState('');

  const trimmed = inputValue.trim();
  const error = validateNoteTags(trimmed && !tags.includes(trimmed) ? [...tags, trimmed] : tags);
  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (error) return;
      if (trimmed && !tags.includes(trimmed)) {
        onChange([...tags, trimmed]);
      }
      setInputValue('');
    }
  };

  const handleDelete = (tagToDelete: string) => {
    onChange(tags.filter((t) => t !== tagToDelete));
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: tags.length > 0 ? 1 : 0 }}>
        {tags.map((tag) => (
          <Chip
            key={tag}
            label={tag}
            size="small"
            onDelete={disabled ? undefined : () => handleDelete(tag)}
            disabled={disabled}
          />
        ))}
      </Box>

      <TextField
        size="small"
        fullWidth
        value={inputValue}
        error={Boolean(error)}
        helperText={error}
        placeholder={placeholder}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
      />
    </Box>
  );
}
