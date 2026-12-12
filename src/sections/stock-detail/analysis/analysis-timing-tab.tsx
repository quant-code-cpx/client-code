import { useCallback } from 'react';

import Stack from '@mui/material/Stack';

import { stockDetailApi } from 'src/api/stock';

import { useAnalysisRequest } from './use-analysis-request';
import { AnalysisTimingScoreCard } from './analysis-timing-score-card';
import { AnalysisTimingDetailsTable } from './analysis-timing-details-table';
import { AnalysisTimingSignalTimeline } from './analysis-timing-signal-timeline';

// ----------------------------------------------------------------------

type Props = { tsCode: string };

export function AnalysisTimingTab({ tsCode }: Props) {
  const load = useCallback(
    (signal: AbortSignal) => stockDetailApi.timingSignals(tsCode, undefined, signal),
    [tsCode]
  );
  const { data, placeholder } = useAnalysisRequest(tsCode ? load : null, '获取择时信号数据失败');
  if (!data) return placeholder;
  return (
    <Stack spacing={3}>
      <AnalysisTimingScoreCard scoreSummary={data.scoreSummary} />
      <AnalysisTimingDetailsTable details={data.scoreSummary.details} />
      <AnalysisTimingSignalTimeline signals={data.signals} />
    </Stack>
  );
}
