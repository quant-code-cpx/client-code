import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { RANKING_FACTORS } from './constants';
import { readStrategyConfig } from './utils/strategy-config';
import {
  MaCrossPanel,
  CustomPoolPanel,
  FactorRankingPanel,
  ScreeningRotationPanel,
} from './backtest-strategy-template-panels';

import type { BacktestRunForm } from './types';

// ----------------------------------------------------------------------

interface BacktestStrategyConfigPanelProps {
  selectedTemplateId: string;
  form: Pick<BacktestRunForm, 'strategyConfig' | 'customUniverseTsCodes'>;
  fieldIdPrefix?: string;
  onChange: (updates: Partial<BacktestRunForm>) => void;
}

export function BacktestStrategyConfigPanel({
  selectedTemplateId,
  form,
  fieldIdPrefix = 'backtest-strategy-config',
  onChange,
}: BacktestStrategyConfigPanelProps) {
  const { strategyConfig } = form;

  const renderPanel = () => {
    switch (selectedTemplateId) {
      case 'MA_CROSS_SINGLE':
        return (
          <MaCrossPanel
            config={readStrategyConfig(selectedTemplateId, strategyConfig)}
            fieldIdPrefix={fieldIdPrefix}
            onChange={(config) => onChange({ strategyConfig: config })}
          />
        );

      case 'SCREENING_ROTATION':
        return (
          <ScreeningRotationPanel
            config={readStrategyConfig(selectedTemplateId, strategyConfig)}
            fieldIdPrefix={fieldIdPrefix}
            onChange={(config) => onChange({ strategyConfig: config })}
          />
        );

      case 'FACTOR_RANKING':
        return (
          <FactorRankingPanel
            config={readStrategyConfig(selectedTemplateId, strategyConfig)}
            onChange={(config) => onChange({ strategyConfig: config })}
            factorOptions={RANKING_FACTORS}
          />
        );

      case 'CUSTOM_POOL_REBALANCE':
        return (
          <CustomPoolPanel
            config={readStrategyConfig(selectedTemplateId, strategyConfig)}
            onChange={(config) => onChange({ strategyConfig: config })}
            availableTsCodes={form.customUniverseTsCodes}
          />
        );

      case 'FACTOR_SCREENING_ROTATION':
        return (
          <Alert severity="info" sx={{ mt: 1 }}>
            此模板由因子市场模块触发，策略条件已预置传入，无需手动配置。如需修改条件，请返回「因子市场」重新发起回测。
          </Alert>
        );

      default:
        return (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            请先选择策略模板
          </Typography>
        );
    }
  };

  return (
    <Card>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
          策略参数
        </Typography>
        {renderPanel()}
      </CardContent>
    </Card>
  );
}
