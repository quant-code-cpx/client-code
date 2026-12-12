import type { SectorFlowTrendItem } from 'src/api/market';

import { useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import Skeleton from '@mui/material/Skeleton';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { fmtTradeDate as fmtDate } from 'src/utils/format-time';
import { yuanToYi, fFlowAxisYi, fSignedFlowYi } from 'src/utils/format-number';

import { fetchSectorFlowTrend } from 'src/api/market';

import { Chart, useChart } from 'src/components/chart';

// ----------------------------------------------------------------------

type Props = {
  tradeDate?: string;
  tsCode: string;
  sectorName: string;
  contentType?: 'INDUSTRY' | 'CONCEPT' | 'REGION';
  days?: number;
  open: boolean;
};

export function SectorFlowTrendChart({
  tsCode,
  sectorName,
  contentType,
  days = 20,
  open,
  tradeDate,
}: Props) {
  const theme = useTheme();
  const [data, setData] = useState<
    Array<Omit<SectorFlowTrendItem, 'cumulativeNet'> & { cumulativeNet: number | null }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open || !tsCode) return undefined;

    let cancelled = false;
    setLoading(true);
    setError('');
    setData([]);

    fetchSectorFlowTrend({
      ts_code: tsCode,
      content_type: contentType,
      days: tradeDate ? 60 : days,
    })
      .then((res) => {
        if (cancelled) return;
        const rows = res?.data ?? [];
        if (!tradeDate) {
          setData(rows);
          return;
        }
        const filtered = rows
          .filter((row) => fmtDate(row.tradeDate, 'YYYYMMDD') <= tradeDate)
          .slice(-days);
        if (!filtered.length) setError('所选日期超出最近 60 个交易日的可用明细范围');
        const base = filtered[0];
        const prior = base && base.netAmount != null ? base.cumulativeNet - base.netAmount : null;
        setData(
          filtered.map((row) => ({
            ...row,
            cumulativeNet: prior == null ? null : row.cumulativeNet - prior,
          }))
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '加载板块资金趋势失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tsCode, contentType, days, open, tradeDate, attempt]);

  const categories = data.map((d) => fmtDate(d.tradeDate));
  const dailyNet = data.map((d) => yuanToYi(d.netAmount));
  const cumulativeNet = data.map((d) => yuanToYi(d.cumulativeNet));

  const chartOptions = useChart({
    chart: { type: 'line', stacked: false },
    stroke: { width: [0, 2], curve: 'smooth' },
    plotOptions: {
      bar: {
        columnWidth: '60%',
        borderRadius: 2,
        colors: {
          ranges: [
            { from: -9999999, to: 0, color: theme.palette.success.main },
            { from: 0, to: 9999999, color: theme.palette.error.main },
          ],
        },
      },
    },
    xaxis: {
      categories,
      labels: { rotate: -30 },
    },
    yaxis: [
      {
        title: { text: '每日净流入(亿)' },
        labels: {
          formatter: fFlowAxisYi,
        },
      },
      {
        opposite: true,
        title: { text: '累计净流入(亿)' },
        labels: {
          formatter: fFlowAxisYi,
        },
      },
    ],
    tooltip: { shared: true, intersect: false, y: { formatter: fSignedFlowYi } },
    legend: { show: true },
  });

  const series = [
    { name: '每日净流入', type: 'column', data: dailyNet },
    { name: '累计净流入', type: 'line', data: cumulativeNet },
  ];

  return (
    <Collapse in={open} unmountOnExit>
      <Card sx={{ mt: 2 }}>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 2 }}>
            {sectorName}板块资金流趋势
          </Typography>

          {error && (
            <Alert
              severity="error"
              action={<Button onClick={() => setAttempt((n) => n + 1)}>重试</Button>}
              sx={{ mb: 2 }}
            >
              {error}
            </Alert>
          )}

          {loading ? (
            <Skeleton variant="rectangular" height={280} />
          ) : data.length === 0 ? (
            <Box
              sx={{
                height: 280,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'text.secondary',
              }}
            >
              <Typography variant="body2">暂无数据</Typography>
            </Box>
          ) : (
            <Chart type="line" series={series} options={chartOptions} sx={{ height: 280 }} />
          )}
        </CardContent>
      </Card>
    </Collapse>
  );
}
