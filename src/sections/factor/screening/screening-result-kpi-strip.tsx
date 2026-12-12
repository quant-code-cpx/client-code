import type { FactorScreeningResult } from 'src/api/factor';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';

import { fmtTradeDate } from 'src/utils/format-time';

export function ScreeningResultKpiStrip({ result }: { result: FactorScreeningResult | null }) {
  if (!result) return null;
  const size = result.summary?.universeSize;
  const matched = result.summary?.matchedCount ?? result.total;
  const rate = size != null && size > 0 ? `${((matched / size) * 100).toFixed(1)}%` : '—';
  const metrics = [
    ['股票池', size?.toLocaleString() ?? '—'],
    ['命中数', matched.toLocaleString()],
    ['命中率', rate],
    ['快照日期', fmtTradeDate(result.tradeDate)],
  ];
  return (
    <Card sx={{ display: 'flex', mb: 2, p: 2, gap: 5 }}>
      {metrics.map(([label, value]) => (
        <Box key={label}>
          <Typography variant="caption" color="text.secondary">
            {label}
          </Typography>
          <Typography variant="subtitle1" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            {value}
          </Typography>
        </Box>
      ))}
    </Card>
  );
}
