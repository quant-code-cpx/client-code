import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';

import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------

export type WalkForwardCreateMode = 'WF_ROLLING' | 'ROLLING';

type Props = {
  value: WalkForwardCreateMode;
  onChange: (value: WalkForwardCreateMode) => void;
};

export function WalkForwardCreateModeTabs({ value, onChange }: Props) {
  return (
    <Box sx={{ mb: 3 }}>
      <Tabs
        value={value}
        variant="scrollable"
        scrollButtons="auto"
        aria-label="walk forward create mode tabs"
        onChange={(_, next: WalkForwardCreateMode) => onChange(next)}
        sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
      >
        <Tab
          value="WF_ROLLING"
          icon={<Iconify icon="solar:restart-bold" width={18} />}
          iconPosition="start"
          label="滚动 WF"
        />
        <Tab
          value="ROLLING"
          icon={<Iconify icon="solar:history-bold" width={18} />}
          iconPosition="start"
          label="滚动窗口"
        />
      </Tabs>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        滚动 WF 可配置步进天数。滚动窗口按固定持有期步进。
      </Typography>
    </Box>
  );
}
