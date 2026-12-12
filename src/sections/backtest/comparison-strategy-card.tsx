import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Select from '@mui/material/Select';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import FormControl from '@mui/material/FormControl';

import { Iconify } from 'src/components/iconify';

import { BacktestStockAutocomplete } from './backtest-stock-autocomplete';
import { isStrategyTemplateId, restoreComparisonStrategy } from './utils/strategy-config';
import {
  MaCrossPanel,
  CustomPoolPanel,
  FactorRankingPanel,
  ScreeningRotationPanel,
} from './backtest-strategy-template-panels';
import {
  RANKING_FACTORS,
  STRATEGY_TYPE_LABEL,
  STRATEGY_TYPE_OPTIONS,
  DEFAULT_STRATEGY_CONFIGS,
  REBALANCE_FREQUENCY_OPTIONS,
} from './constants';

import type { StrategyTemplateId, ComparisonStrategyFormItem } from './types';

// ----------------------------------------------------------------------

type Props = {
  index: number;
  item: ComparisonStrategyFormItem;
  onChange: (next: ComparisonStrategyFormItem) => void;
  onRemove: () => void;
  canRemove: boolean;
};

export function ComparisonStrategyCard({ index, item, onChange, onRemove, canRemove }: Props) {
  const fieldIdPrefix = `comparison-strategy-${index}`;

  const selectStrategy = (type: StrategyTemplateId) => {
    if (item.strategyType === type) return;
    onChange({ ...item, ...restoreComparisonStrategy(type, DEFAULT_STRATEGY_CONFIGS[type]) });
  };

  const renderConfig = () => {
    switch (item.strategyType) {
      case 'MA_CROSS_SINGLE':
        return (
          <MaCrossPanel
            config={item.strategyConfig}
            fieldIdPrefix={fieldIdPrefix}
            onChange={(strategyConfig) => onChange({ ...item, strategyConfig })}
          />
        );
      case 'SCREENING_ROTATION':
        return (
          <ScreeningRotationPanel
            config={item.strategyConfig}
            fieldIdPrefix={fieldIdPrefix}
            onChange={(strategyConfig) => onChange({ ...item, strategyConfig })}
          />
        );
      case 'FACTOR_RANKING':
        return (
          <FactorRankingPanel
            config={item.strategyConfig}
            factorOptions={RANKING_FACTORS}
            onChange={(strategyConfig) => onChange({ ...item, strategyConfig })}
          />
        );
      case 'FACTOR_SCREENING_ROTATION':
        return <Alert severity="info">已保留历史因子选股条件。如需修改，请返回因子市场。</Alert>;
      case 'CUSTOM_POOL_REBALANCE': {
        const { strategyConfig: config } = item;
        return (
          <>
            <BacktestStockAutocomplete
              label={`策略 ${index + 1} 股票池标的`}
              value={config.tsCodes}
              maxItems={Math.max(100, config.tsCodes.length)}
              helperText="最多 100 只，实际交易范围为策略标的与通用股票池的交集。"
              onChange={(tsCodes) =>
                onChange({
                  ...item,
                  strategyConfig: {
                    ...config,
                    tsCodes,
                    customWeights: config.customWeights.filter((entry) =>
                      tsCodes.includes(entry.tsCode)
                    ),
                  },
                })
              }
            />
            {config.tsCodes.length > 0 && (
              <CustomPoolPanel
                showPoolHint={false}
                config={config}
                availableTsCodes={config.tsCodes}
                onChange={(strategyConfig) => onChange({ ...item, strategyConfig })}
              />
            )}
          </>
        );
      }
      default:
        return <Alert severity="error">策略类型不受支持，请重新选择。</Alert>;
    }
  };

  return (
    <Card variant="outlined">
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <Typography variant="subtitle2" sx={{ flex: 1 }}>
            策略 {index + 1}
          </Typography>
          {canRemove && (
            <Tooltip title={`删除策略 ${index + 1}`}>
              <IconButton
                size="small"
                color="error"
                aria-label={`删除策略 ${index + 1}`}
                onClick={onRemove}
              >
                <Iconify icon="solar:trash-bin-trash-bold" width={18} />
              </IconButton>
            </Tooltip>
          )}
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField
            id={`${fieldIdPrefix}-label`}
            name={`${fieldIdPrefix}-label`}
            fullWidth
            size="small"
            label="策略标签 (可选)"
            value={item.label}
            onChange={(e) => onChange({ ...item, label: e.target.value })}
            placeholder={`策略 ${index + 1}…`}
          />

          <Box sx={{ display: 'flex', gap: 2 }}>
            <FormControl size="small" fullWidth>
              <InputLabel id={`${fieldIdPrefix}-type-label`}>策略类型</InputLabel>
              <Select
                id={`${fieldIdPrefix}-type`}
                name={`${fieldIdPrefix}-type`}
                labelId={`${fieldIdPrefix}-type-label`}
                label="策略类型"
                value={item.strategyType}
                onChange={(e) => {
                  if (isStrategyTemplateId(e.target.value)) selectStrategy(e.target.value);
                }}
              >
                {item.strategyType === 'FACTOR_SCREENING_ROTATION' && (
                  <MenuItem value={item.strategyType}>
                    {STRATEGY_TYPE_LABEL[item.strategyType]}
                  </MenuItem>
                )}
                {STRATEGY_TYPE_OPTIONS.filter((o) => o.value !== '').map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 140 }}>
              <InputLabel id={`${fieldIdPrefix}-rebalance-label`}>调仓频率</InputLabel>
              <Select
                id={`${fieldIdPrefix}-rebalance`}
                name={`${fieldIdPrefix}-rebalanceFrequency`}
                labelId={`${fieldIdPrefix}-rebalance-label`}
                label="调仓频率"
                value={item.rebalanceFrequency}
                onChange={(e) => onChange({ ...item, rebalanceFrequency: e.target.value })}
              >
                {REBALANCE_FREQUENCY_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          {renderConfig()}
        </Box>
      </CardContent>
    </Card>
  );
}
