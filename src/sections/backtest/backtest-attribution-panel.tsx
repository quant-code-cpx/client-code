import type { BrinsonAttributionResponse } from 'src/api/backtest';

import { useState, useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import FormControl from '@mui/material/FormControl';
import CardContent from '@mui/material/CardContent';
import TableContainer from '@mui/material/TableContainer';

import { fDate } from 'src/utils/format-time';

import { runAttribution } from 'src/api/backtest';

// ----------------------------------------------------------------------

interface BacktestAttributionPanelProps {
  runId: string;
}

function fPct(v: number | null | undefined, signed = true) {
  if (v == null) return '--';
  return `${signed && v > 0 ? '+' : ''}${(v * 100).toFixed(2)}%`;
}

function colorSx(v: number | null | undefined) {
  if (v == null) return {};
  if (v === 0) return { color: 'text.secondary' };
  return { color: v > 0 ? 'error.main' : 'success.main' };
}

export function BacktestAttributionPanel({ runId }: BacktestAttributionPanelProps) {
  const [benchmarkTsCode, setBenchmarkTsCode] = useState('000300.SH');
  const [granularity, setGranularity] = useState<'MONTHLY' | 'DAILY' | 'WEEKLY'>('MONTHLY');
  const [result, setResult] = useState<BrinsonAttributionResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRun = useCallback(async () => {
    setLoading(true);
    setResult(null);
    setError('');
    try {
      const res = await runAttribution({ runId, benchmarkTsCode, granularity });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '归因分析失败');
    } finally {
      setLoading(false);
    }
  }, [runId, benchmarkTsCode, granularity]);

  return (
    <Box sx={{ p: 3 }}>
      {/* Controls */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 3 }}>
        <FormControl size="small" sx={{ width: 200 }}>
          <InputLabel id="attribution-基准指数">基准指数</InputLabel>
          <Select
            labelId="attribution-基准指数"
            label="基准指数"
            value={benchmarkTsCode}
            onChange={(e) => {
              setResult(null);
              setBenchmarkTsCode(e.target.value);
            }}
            disabled={loading}
          >
            <MenuItem value="000300.SH">沪深300</MenuItem>
            <MenuItem value="000905.SH">中证500</MenuItem>
            <MenuItem value="000985.SH">中证全指</MenuItem>
            <MenuItem value="399001.SZ">深证成指</MenuItem>
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ width: 140 }}>
          <InputLabel id="attribution-分析频率">分析频率</InputLabel>
          <Select
            labelId="attribution-分析频率"
            label="分析频率"
            value={granularity}
            onChange={(e) => {
              setResult(null);
              setGranularity(e.target.value as typeof granularity);
            }}
            disabled={loading}
          >
            <MenuItem value="MONTHLY">月度</MenuItem>
            <MenuItem value="WEEKLY">周度</MenuItem>
            <MenuItem value="DAILY">日度</MenuItem>
          </Select>
        </FormControl>

        <Button variant="contained" onClick={handleRun} loading={loading} disabled={loading}>
          {loading ? '分析中…' : '运行归因'}
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {result && !result.periods.length && !result.industries.length && (
        <Alert severity="info">所选区间暂无可用归因数据</Alert>
      )}
      {result && (result.periods.length > 0 || result.industries.length > 0) && (
        <>
          {/* Cumulative summary */}
          <Grid container spacing={2} sx={{ mb: 3 }}>
            {[
              { label: '配置效应', value: result.totalAllocationEffect },
              { label: '选择效应', value: result.totalSelectionEffect },
              { label: '交互效应', value: result.totalInteractionEffect },
              { label: '超额收益', value: result.excessReturn },
            ].map((item) => (
              <Grid key={item.label} size={{ xs: 6, sm: 3 }}>
                <Card variant="outlined">
                  <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary', display: 'block' }}
                    >
                      {item.label}（累计）
                    </Typography>
                    <Typography
                      variant="h5"
                      sx={{
                        mt: 0.5,
                        color:
                          item.value > 0
                            ? 'error.main'
                            : item.value < 0
                              ? 'success.main'
                              : 'text.secondary',
                      }}
                    >
                      {fPct(item.value)}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>

          {/* Period attribution table */}
          <Card>
            <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
              <Box sx={{ px: 2, py: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  分期归因
                </Typography>
              </Box>
              <Divider />
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>期间</TableCell>
                      <TableCell align="right">超额收益</TableCell>
                      <TableCell align="right">配置效应</TableCell>
                      <TableCell align="right">选择效应</TableCell>
                      <TableCell align="right">交互效应</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {result.periods.map((row) => (
                      <TableRow key={row.startDate}>
                        <TableCell>
                          {fDate(row.startDate, 'YYYY-MM-DD')} 至 {fDate(row.endDate, 'YYYY-MM-DD')}
                        </TableCell>
                        {[
                          row.excessReturn,
                          row.allocationEffect,
                          row.selectionEffect,
                          row.interactionEffect,
                        ].map((value, idx) => (
                          <TableCell key={idx} align="right" sx={colorSx(value)}>
                            {fPct(value)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
          <Card sx={{ mt: 2, p: 2 }}>
            <Typography variant="subtitle2">全区间行业归因</Typography>
            {!result.industries.length ? (
              <Typography>暂无行业明细</Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>行业</TableCell>
                      {['组合权重', '基准权重', '组合收益', '基准收益', '总归因'].map((label) => (
                        <TableCell key={label} align="right">
                          {label}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {result.industries.map((ind) => (
                      <TableRow key={ind.industryCode}>
                        <TableCell>{ind.industryName}</TableCell>
                        <TableCell align="right">{fPct(ind.portfolioWeight, false)}</TableCell>
                        <TableCell align="right">{fPct(ind.benchmarkWeight, false)}</TableCell>
                        {[ind.portfolioReturn, ind.benchmarkReturn, ind.totalEffect].map(
                          (value, idx) => (
                            <TableCell key={idx} align="right" sx={colorSx(value)}>
                              {fPct(value)}
                            </TableCell>
                          )
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        </>
      )}

      {!result && !loading && (
        <Box
          sx={{
            height: 180,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px dashed',
            borderColor: 'divider',
            borderRadius: 2,
          }}
        >
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            选择基准指数和分析频率后，点击「运行归因」
          </Typography>
        </Box>
      )}
    </Box>
  );
}
