import type { StrategyTemplate } from 'src/api/backtest';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { Iconify } from 'src/components/iconify';

interface BacktestTemplateCardsProps {
  templates: StrategyTemplate[];
  selectedTemplateId: string;
  onSelect: (templateId: string) => void;
}

export function BacktestTemplateCards({
  templates,
  selectedTemplateId,
  onSelect,
}: BacktestTemplateCardsProps) {
  const active = templates.find((item) => item.id === selectedTemplateId);
  return (
    <Box>
      <ToggleButtonGroup
        exclusive
        fullWidth
        aria-label="策略模板"
        value={selectedTemplateId}
        onChange={(_, next: string | null) => {
          if (next) onSelect(next);
        }}
      >
        {templates.map((tmpl) => (
          <ToggleButton value={tmpl.id} key={tmpl.id} sx={{ gap: 0.75, py: 1.25 }}>
            {tmpl.id === selectedTemplateId && (
              <Iconify icon="solar:check-circle-bold" width={18} />
            )}
            {tmpl.name}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {active && (
        <Typography sx={{ mt: 1 }} variant="body2" color="text.secondary">
          {active.description}
        </Typography>
      )}
    </Box>
  );
}
