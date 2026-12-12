import type { FactorDef, FactorScreeningConditionPassCount } from 'src/api/factor';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import LinearProgress from '@mui/material/LinearProgress';

type Props = {
  data: FactorScreeningConditionPassCount[] | undefined;
  universeSize?: number;
  allFactors: FactorDef[];
};
export function ScreeningFunnelPreview({ data, universeSize, allFactors }: Props) {
  if (!data?.length) return null;
  return (
    <Card sx={{ mb: 2, p: 2 }}>
      <Typography variant="subtitle2">条件命中漏斗</Typography>
      {data.map((item, i) => {
        const before = i === 0 ? universeSize : data[i - 1].remainingCount;
        const name = allFactors.find((f) => f.name === item.factorName)?.label ?? item.factorName;
        return (
          <Box key={item.factorName} sx={{ mt: 1.5 }}>
            <Typography variant="body2">
              {name} · {before ?? '—'} → {item.remainingCount ?? '—'} 只（单项通过 {item.passCount}{' '}
              只）
            </Typography>
            {universeSize != null && universeSize > 0 && item.remainingCount != null && (
              <LinearProgress
                aria-label={`${name} 累计命中率`}
                variant="determinate"
                value={(item.remainingCount / universeSize) * 100}
                sx={{ mt: 0.5 }}
              />
            )}
          </Box>
        );
      })}
    </Card>
  );
}
