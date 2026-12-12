import { useCallback } from 'react';

import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';

import { stockDetailApi } from 'src/api/stock';

import { useAnalysisRequest } from './use-analysis-request';
import { AnalysisMarginChart } from './analysis-margin-chart';
import { AnalysisMarginSummaryCard } from './analysis-margin-summary-card';

// ----------------------------------------------------------------------

type Props = { tsCode: string };

export function AnalysisMarginTab({ tsCode }: Props) {
  const load = useCallback(
    (signal: AbortSignal) => stockDetailApi.marginData(tsCode, undefined, signal),
    [tsCode]
  );
  const { data, placeholder } = useAnalysisRequest(tsCode ? load : null, '获取融资融券数据失败');
  if (!data) return placeholder;
  if (!data.available) {
    return <Alert severity="info">该股票暂无融资融券数据（可能未纳入两融标的或数据未同步）</Alert>;
  }

  return (
    <Stack spacing={3}>
      <AnalysisMarginSummaryCard summary={data.summary} />
      <AnalysisMarginChart history={data.history} />
    </Stack>
  );
}
