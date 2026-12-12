import type { StockSearchItem } from 'src/api/stock';
import type { PlanAction, HoldingDetailItem } from 'src/api/portfolio';

export type RebalanceTargetRow = {
  rowKey: string;
  stock: StockSearchItem | null;
  fromHolding?: boolean;
  targetWeight: number | '';
};

export const REBALANCE_ACTION_LABELS: Record<string, string> = {
  BUY: '买入',
  SELL: '卖出',
  ADJUST: '调整',
  HOLD: '持有',
  SKIP: '跳过',
};

export const REBALANCE_ACTION_COLORS: Record<
  string,
  'success' | 'error' | 'info' | 'default' | 'warning' | 'primary' | 'secondary'
> = {
  BUY: 'success',
  SELL: 'error',
  ADJUST: 'info',
  HOLD: 'default',
  SKIP: 'warning',
};

export const EMPTY_REBALANCE_TARGET: RebalanceTargetRow = {
  rowKey: 'initial',
  stock: null,
  targetWeight: '',
};

export function toOptionalRebalanceNumber(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return Number(trimmed);
}

export function stockFromHolding(holding: HoldingDetailItem): StockSearchItem {
  return {
    tsCode: holding.tsCode,
    symbol: '',
    name: holding.stockName,
    market: null,
    industry: holding.industry,
    listStatus: null,
  };
}

export const SKIP_REASONS: Record<string, string> = {
  SUSPENDED: '停牌',
  NO_PRICE: '缺少报价',
  LOT_SIZE: '目标数量不足一手',
};

export function buildRebalanceOrderText(actions: PlanAction[]): string {
  if (actions.some((item) => item.action === 'SKIP')) return '部分持仓未参与调仓，请核对跳过原因。';
  const rows = actions
    .filter((action) => action.action !== 'HOLD' && action.deltaQuantity !== 0)
    .map((action) => {
      const direction = action.deltaQuantity > 0 ? '买入' : '卖出';
      return [direction, action.tsCode, action.stockName, Math.abs(action.deltaQuantity)].join(
        '\t'
      );
    });

  if (rows.length === 0) return '无需调仓，当前持仓已符合目标权重。';
  return ['方向\t股票代码\t股票名称\t数量', ...rows].join('\n');
}
