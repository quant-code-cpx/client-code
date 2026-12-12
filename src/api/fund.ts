import { apiClient } from './client';

type InstitutionalHolder = {
  ts_code: string;
  fund_name?: string | null;
  mkv?: number | null;
  amount?: number | null;
  stk_mkv_ratio?: number | null;
  stk_float_ratio?: number | null;
};

export type InstitutionalSummary = {
  symbol: string;
  end_date: string;
  fund_count: number;
  total_mkv?: number | null;
  total_amount?: number | null;
  avg_stk_float_ratio?: number | null;
  holders: InstitutionalHolder[];
};

export type FundHoldingItem = {
  fundCode: string;
  fundName: string | null;
  tsCode: string;
  /** 持仓市值（万元） */
  marketValue: number | null;
  /** 占基金净值比例（百分点） */
  navPercent: number | null;
  /** 持股数量（万股） */
  holdVolume: number | null;
  endDate: string;
};

export type EtfFlowItem = {
  ts_code: string;
  fund_name?: string | null;
  trade_date: string;
  fd_share?: number | null;
  share_delta?: number | null;
  flow_direction: 'inflow' | 'outflow' | 'flat';
};

export function fetchInstitutionalSummary(query?: {
  symbol?: string;
  end_date?: string;
  limit?: number;
}) {
  return apiClient.post<InstitutionalSummary[]>('/api/fund/institutional-summary', query ?? {});
}

export async function fetchInstitutionalHoldings(
  tsCode: string,
  query?: { end_date?: string }
): Promise<FundHoldingItem[]> {
  const summaries = await fetchInstitutionalSummary({ ...query, symbol: tsCode });
  const summary = summaries.find((item) => item.symbol === tsCode);
  if (!summary) return [];
  return summary.holders.map((holder) => ({
    fundCode: holder.ts_code,
    fundName: holder.fund_name ?? null,
    tsCode,
    marketValue: holder.mkv == null ? null : holder.mkv / 10000,
    holdVolume: holder.amount == null ? null : holder.amount / 10000,
    navPercent: holder.stk_mkv_ratio ?? null,
    endDate: summary.end_date,
  }));
}

export function fetchEtfFlow(query?: { days?: number; ts_code?: string; start_date?: string }) {
  return apiClient.post<EtfFlowItem[]>('/api/fund/etf-flow', query ?? {});
}
