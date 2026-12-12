import type { Strategy } from 'src/api/strategy';
import type { PortfolioListItem } from 'src/api/portfolio';

import { useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Autocomplete from '@mui/material/Autocomplete';
import FormControlLabel from '@mui/material/FormControlLabel';

import { listStrategies } from 'src/api/strategy';
import { listPortfolios } from 'src/api/portfolio';

import { CompletedRunPicker } from './completed-run-picker';

import type { GenerateFormProps, GenerateStrategyParams } from './types';

type Props = GenerateFormProps<GenerateStrategyParams>;

export function GenerateFormStrategy({ value, onChange, onValidChange }: Props) {
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [portfolios, setPortfolios] = useState<PortfolioListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [strategyResult, portfolioResult] = await Promise.allSettled([
      listStrategies({ pageSize: 100 }),
      listPortfolios(),
    ]);
    const failures: string[] = [];

    if (strategyResult.status === 'fulfilled') {
      setStrategies(strategyResult.value.strategies ?? []);
    } else {
      failures.push('策略');
    }
    if (portfolioResult.status === 'fulfilled') {
      setPortfolios(portfolioResult.value);
    } else {
      failures.push('组合');
    }

    setError(failures.length > 0 ? `${failures.join('、')}加载失败` : '');
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selectedStrategy = strategies.find((s) => s.id === value.strategyId) ?? null;
  const selectedPortfolio = portfolios.find((p) => p.id === value.portfolioId) ?? null;

  const setSection = (k: keyof NonNullable<GenerateStrategyParams['sections']>, on: boolean) => {
    onChange({
      ...value,
      sections: { ...(value.sections ?? {}), [k]: on },
    });
  };

  // Default sections to all on if not set
  const sections = value.sections ?? {
    performance: true,
    holdings: true,
    riskAssessment: true,
    tradeLog: false,
  };

  return (
    <Stack spacing={2}>
      {error && (
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={load} disabled={loading}>
              重试
            </Button>
          }
        >
          {error}
        </Alert>
      )}
      <CompletedRunPicker
        runId={value.backtestRunId}
        onChange={(backtestRunId) => onChange({ ...value, backtestRunId })}
        onValidChange={onValidChange}
      />

      <Autocomplete
        size="small"
        loading={loading}
        options={strategies}
        value={selectedStrategy}
        getOptionLabel={(o) => `${o.name} · v${o.version}`}
        onChange={(_, opt) => onChange({ ...value, strategyId: opt?.id })}
        renderInput={(params) => <TextField {...params} label="选择策略（可选）" />}
      />

      <Autocomplete
        size="small"
        loading={loading}
        options={portfolios}
        value={selectedPortfolio}
        getOptionLabel={(o) => o.name}
        onChange={(_, opt) => {
          const portfolioId = opt?.id;
          onChange({
            ...value,
            portfolioId,
            sections:
              !portfolioId && value.sections?.tradeLog
                ? { ...value.sections, tradeLog: false }
                : value.sections,
          });
        }}
        renderInput={(params) => <TextField {...params} label="选择参考组合（可选）" />}
      />

      <Box>
        <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>
          包含章节
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 2 }}>
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={sections.performance ?? true}
                onChange={(e) => setSection('performance', e.target.checked)}
              />
            }
            label="回测表现"
          />
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={sections.holdings ?? true}
                onChange={(e) => setSection('holdings', e.target.checked)}
              />
            }
            label="持仓分析"
          />
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={sections.riskAssessment ?? true}
                onChange={(e) => setSection('riskAssessment', e.target.checked)}
              />
            }
            label="风险评估"
          />
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={sections.tradeLog ?? false}
                onChange={(e) => setSection('tradeLog', e.target.checked)}
                disabled={!value.portfolioId}
              />
            }
            label={value.portfolioId ? '交易日志' : '交易日志（需先选择组合）'}
          />
        </Box>
      </Box>
    </Stack>
  );
}
