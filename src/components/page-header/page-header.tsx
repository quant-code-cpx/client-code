import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

import type { PageHeaderProps } from './types';

// ----------------------------------------------------------------------

/**
 * Standard page title bar.
 *
 * Usage:
 *   <PageHeader title="我的组合" action={<Button>新建</Button>} sx={{ mb: 3 }} />
 */
export function PageHeader({
  title,
  action,
  description,
  variant = 'h4',
  component = 'h1',
  sx = [],
}: PageHeaderProps) {
  return (
    <Box
      sx={[
        {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          flexWrap: 'wrap',
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography component={component} variant={variant}>
          {title}
        </Typography>
        {description && (
          <Typography component="div" variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>
            {description}
          </Typography>
        )}
      </Box>
      {action}
    </Box>
  );
}
