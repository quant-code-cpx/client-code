import { useCallback } from 'react';

import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';

import { stockDetailApi } from 'src/api/stock';

import { useAnalysisRequest } from './use-analysis-request';
import { AnalysisChipSummaryCard } from './analysis-chip-summary-card';
import { AnalysisChipDistributionChart } from './analysis-chip-distribution-chart';

// ----------------------------------------------------------------------

type Props = { tsCode: string };

export function AnalysisChipTab({ tsCode }: Props) {
  const load = useCallback(
    (signal: AbortSignal) => stockDetailApi.chipDistribution(tsCode, undefined, signal),
    [tsCode]
  );
  const { data, placeholder } = useAnalysisRequest(tsCode ? load : null, '获取筹码分布数据失败');
  if (!data) return placeholder;
  return (
    <Stack spacing={3}>
      {data.isEstimated ? (
        <Alert severity="warning">⚠️ 数据为估算值，仅供参考</Alert>
      ) : (
        <Alert severity="success" icon={false}>
          数据来源：Tushare 官方
        </Alert>
      )}
      <AnalysisChipDistributionChart
        distribution={data.distribution}
        currentPrice={data.currentPrice}
        avgCost={data.concentration.avgCost}
      />
      <AnalysisChipSummaryCard
        concentration={data.concentration}
        keyLevels={data.keyLevels}
        currentPrice={data.currentPrice}
      />
    </Stack>
  );
}
