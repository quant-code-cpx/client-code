import type { Dayjs } from 'dayjs';
import type { StockSearchItem } from 'src/api/stock';
import type {
  EventType,
  EventSample,
  EventTypeItem,
  EventAnalyzeParams,
} from 'src/api/event-study';

import { useState, useCallback } from 'react';

import Tab from '@mui/material/Tab';
import Box from '@mui/material/Box';
import Tabs from '@mui/material/Tabs';
import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Slider from '@mui/material/Slider';
import MenuItem from '@mui/material/MenuItem';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import FormControl from '@mui/material/FormControl';

import { useListRequest } from 'src/hooks/use-list-request';

import { analyzeEvent } from 'src/api/event-study';

import { DatePicker } from 'src/components/date-picker';
import { StockSearchAutocomplete } from 'src/components/stock-search-autocomplete';

import { BENCHMARK_OPTIONS } from './constants';
import { DataState } from './_shared/data-state';
import { SampleDetailDrawer } from './_shared/sample-detail-drawer';
import { EventAnalysisSummaryCards } from './event-analysis-summary-cards';
import { EventAnalysisSamplesTable } from './event-analysis-samples-table';
import { EventAnalysisChart, getAnalysisPreDays } from './event-analysis-chart';

// ----------------------------------------------------------------------

type Props = {
  eventTypes: EventTypeItem[];
};

type AnalysisDraft = {
  eventType: EventType | '';
  selectedStock: StockSearchItem | null;
  startDate: Dayjs | null;
  endDate: Dayjs | null;
  preDays: number;
  postDays: number;
  benchmarkCode: string;
};

export function EventAnalysisTab({ eventTypes }: Props) {
  const [draft, setDraft] = useState<AnalysisDraft>({
    eventType: '',
    selectedStock: null,
    startDate: null,
    endDate: null,
    preDays: 5,
    postDays: 20,
    benchmarkCode: '000300.SH',
  });
  const { eventType, selectedStock, startDate, endDate, preDays, postDays, benchmarkCode } = draft;
  const [drawerSample, setDrawerSample] = useState<EventSample | null>(null);
  const [submitted, setSubmitted] = useState<EventAnalyzeParams | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => {
      if (!submitted) throw new Error('尚未提交分析参数');
      return analyzeEvent(submitted, signal);
    },
    [submitted]
  );
  const {
    data: result,
    loading,
    error,
    reload,
  } = useListRequest(load, {
    enabled: submitted !== null,
    errorMessage: '分析失败',
  });

  const change = (patch: Partial<AnalysisDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setSubmitted(null);
    setDrawerSample(null);
  };

  const handleAnalyze = () => {
    if (!eventType) return;
    setDrawerSample(null);
    setSubmitted({
      eventType,
      tsCode: selectedStock?.tsCode || undefined,
      startDate: startDate?.format('YYYYMMDD'),
      endDate: endDate?.format('YYYYMMDD'),
      preDays,
      postDays,
      benchmarkCode,
    });
  };

  return (
    <Stack spacing={3}>
      <Card sx={{ p: 3 }}>
        <Stack spacing={2.5}>
          {/* 基础参数组 */}
          <Box>
            <Typography variant="overline" color="text.secondary">
              基础参数
            </Typography>
            <Grid container spacing={2} sx={{ mt: 0.5 }}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <FormControl fullWidth size="small">
                  <InputLabel id="event-analysis-type-label">事件类型 *</InputLabel>
                  <Select
                    labelId="event-analysis-type-label"
                    value={eventType}
                    label="事件类型 *"
                    onChange={(e) => change({ eventType: e.target.value as EventType })}
                  >
                    {eventTypes.map((et) => (
                      <MenuItem key={et.type} value={et.type}>
                        {et.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <DatePicker
                  label="开始日期"
                  value={startDate}
                  onChange={(v) => change({ startDate: v })}
                  slotProps={{
                    textField: { fullWidth: true },
                  }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <DatePicker
                  label="结束日期"
                  value={endDate}
                  onChange={(v) => change({ endDate: v })}
                  slotProps={{
                    textField: { fullWidth: true },
                  }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <FormControl fullWidth size="small">
                  <InputLabel id="event-analysis-benchmark-label">基准</InputLabel>
                  <Select
                    labelId="event-analysis-benchmark-label"
                    value={benchmarkCode}
                    label="基准"
                    onChange={(e) => change({ benchmarkCode: e.target.value })}
                  >
                    {BENCHMARK_OPTIONS.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            </Grid>
          </Box>

          {/* 样本筛选组 */}
          <Box>
            <Typography variant="overline" color="text.secondary">
              样本筛选
            </Typography>
            <Grid container spacing={2} sx={{ mt: 0.5 }}>
              <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                <StockSearchAutocomplete
                  label="股票代码（可选）"
                  value={selectedStock}
                  onChange={(item) => change({ selectedStock: item })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  事件前 {preDays} 天
                </Typography>
                <Slider
                  aria-label="事件前天数"
                  value={preDays}
                  min={0}
                  max={60}
                  step={1}
                  onChange={(_, v) => change({ preDays: v as number })}
                  valueLabelDisplay="auto"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  事件后 {postDays} 天
                </Typography>
                <Slider
                  aria-label="事件后天数"
                  value={postDays}
                  min={1}
                  max={120}
                  step={1}
                  onChange={(_, v) => change({ postDays: v as number })}
                  valueLabelDisplay="auto"
                />
              </Grid>
            </Grid>
          </Box>

          <Stack direction="row" spacing={1.5}>
            <Button
              variant="contained"
              size="large"
              disabled={!eventType || loading}
              onClick={handleAnalyze}
            >
              开始分析
            </Button>
          </Stack>
        </Stack>
      </Card>

      <DataState
        loading={loading}
        error={error}
        onRetry={reload}
        skeletonHeight={380}
        empty={!result?.sampleCount}
        emptyText={
          !submitted ? '选择事件类型后，点击“开始分析”' : '本次分析没有有效样本，请调整分析条件'
        }
      >
        {result && result.sampleCount > 0 && (
          <>
            <Tabs value="overall">
              <Tab value="overall" label="整体" />
              <Tab value="segments" label="分段对比（未开放）" disabled />
            </Tabs>

            <Alert severity="info">分段对比能力尚未开放；整体事件分析结果仍可正常使用。</Alert>

            <Stack spacing={3}>
              <EventAnalysisSummaryCards result={result} />
              {result.truncated && (
                <Alert severity="warning">候选事件超过分析上限，仅分析了部分样本。</Alert>
              )}
              {!!result.excludedSampleCount && (
                <Alert severity="info">
                  已排除 {result.excludedSampleCount} 条数据不完整的样本。
                </Alert>
              )}
              {result.degreesOfFreedom === 0 && (
                <Alert severity="info">独立样本不足，无法进行显著性检验。</Alert>
              )}
              {result.aarSeries.length > 0 && <EventAnalysisChart result={result} />}
              <Grid container spacing={3}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <EventAnalysisSamplesTable
                    title="超额收益 Top 10"
                    samples={result.topSamples}
                    color="success"
                    onSampleClick={setDrawerSample}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <EventAnalysisSamplesTable
                    title="超额收益 Bottom 10"
                    samples={result.bottomSamples}
                    color="error"
                    onSampleClick={setDrawerSample}
                  />
                </Grid>
              </Grid>
            </Stack>
          </>
        )}
      </DataState>

      <SampleDetailDrawer
        open={drawerSample !== null}
        onClose={() => setDrawerSample(null)}
        sample={drawerSample}
        preDays={result ? getAnalysisPreDays(result) : preDays}
      />
    </Stack>
  );
}
