import type { MomentumRankingItem } from 'src/api/market';

export function rankMomentum(items: MomentumRankingItem[]) {
  return items
    .filter(
      (item): item is MomentumRankingItem & { momentum: number } =>
        item.momentum != null && Number.isFinite(item.momentum)
    )
    .sort((a, b) => b.momentum - a.momentum);
}
