import type { StockHolderGroup, StockShareholdersData } from 'src/api/stock';

import { useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import TableContainer from '@mui/material/TableContainer';

import { fDate } from 'src/utils/format-time';
import { fNumber, fRatePercent } from 'src/utils/format-number';

import { stockDetailApi } from 'src/api/stock';

// ----------------------------------------------------------------------

type Props = { tsCode: string };

function HoldersTable({ title, data }: { title: string; data?: StockHolderGroup }) {
  const holders = data?.holders ?? [];

  if (!holders.length) {
    return (
      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 1 }}>
            {title}
          </Typography>
          <Box sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
            <Typography variant="body2">暂无数据</Typography>
          </Box>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" sx={{ mb: 1.5 }}>
          {title}
        </Typography>
        {data?.endDate != null && (
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>
            报告期 {fDate(data.endDate, 'YYYY-MM-DD')}
          </Typography>
        )}
        <TableContainer>
          <Table size="small" aria-label={title}>
            <TableHead>
              <TableRow>
                <TableCell>排名</TableCell>
                <TableCell>股东名称</TableCell>
                <TableCell>股东性质</TableCell>
                <TableCell align="right">持股数量(股)</TableCell>
                <TableCell align="right">占总股本比例</TableCell>
                <TableCell align="right">占流通股比例</TableCell>
                <TableCell align="right">较上期变动(股)</TableCell>
                <TableCell>公告日</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {holders.map((row, i) => (
                <TableRow key={i} hover>
                  <TableCell>{i + 1}</TableCell>
                  <TableCell>{row.holderName}</TableCell>
                  <TableCell>{row.holderType ?? '-'}</TableCell>
                  <TableCell align="right">
                    {row.holdAmount == null ? '-' : fNumber(row.holdAmount)}
                  </TableCell>
                  <TableCell align="right">{fRatePercent(row.holdRatio)}</TableCell>
                  <TableCell align="right">{fRatePercent(row.holdFloatRatio)}</TableCell>
                  <TableCell align="right">
                    {row.holdChange == null
                      ? '-'
                      : fNumber(row.holdChange, { signDisplay: 'exceptZero' })}
                  </TableCell>
                  <TableCell>{row.annDate ? fDate(row.annDate, 'YYYY-MM-DD') : '-'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------------

export function StockDetailShareholdersTab({ tsCode }: Props) {
  const [data, setData] = useState<StockShareholdersData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(Boolean(tsCode));
    setError('');
    setData(null);
    if (tsCode) {
      stockDetailApi
        .shareholders(tsCode)
        .then((result) => {
          if (active) setData(result);
        })
        .catch((err: unknown) => {
          if (active) setError(err instanceof Error ? err.message : '获取股东数据失败');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [tsCode, retry]);

  if (loading) {
    return (
      <Stack spacing={2}>
        {[...Array(2)].map((_, i) => (
          <Skeleton key={i} variant="rectangular" height={240} sx={{ borderRadius: 1.5 }} />
        ))}
      </Stack>
    );
  }

  if (error) {
    return (
      <Alert
        severity="error"
        sx={{ mt: 2 }}
        action={
          <Button color="inherit" onClick={() => setRetry((count) => count + 1)}>
            重试
          </Button>
        }
      >
        {error}
      </Alert>
    );
  }

  return (
    <Stack spacing={3}>
      <HoldersTable title="前十大股东" data={data?.top10Holders} />
      <HoldersTable title="前十大流通股东" data={data?.top10FloatHolders} />
    </Stack>
  );
}
