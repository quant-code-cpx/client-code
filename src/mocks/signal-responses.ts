import signal from './data/signal.json';

type Query = Record<string, unknown>;

function average(values: Array<number | null>) {
  const valid = values.filter((value): value is number => value != null);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
}

function history(body: Query) {
  const data = signal.history.data;
  const windowKey = body.forwardWindow === 1 ? 'd1' : body.forwardWindow === 20 ? 'd20' : 'd5';
  const groups = data.groups.map((group) => ({
    ...group,
    signals: group.signals.map((item) => ({
      ...item,
      forwardReturn: item.forwardReturn[windowKey],
      excessReturn: item.excessReturn[windowKey],
    })),
  }));
  const rows = groups.flatMap((group) => group.signals);
  const aggregateStats = {
    total: rows.length,
    buyCount: rows.filter((item) => item.action === 'BUY').length,
    sellCount: rows.filter((item) => item.action === 'SELL').length,
    holdCount: rows.filter((item) => item.action === 'HOLD').length,
    avgConfidence: average(rows.map((item) => item.confidence)),
    avgForwardReturn: average(rows.map((item) => item.forwardReturn)),
    avgExcessReturn: average(rows.map((item) => item.excessReturn)),
  };
  return { ...data, total: groups.length, groups, aggregateStats };
}

function compare(body: Query) {
  const ids = Array.isArray(body.strategyIds) ? body.strategyIds : [];
  return signal.compare.data.items
    .filter((row) => ids.includes(row.strategyId))
    .map((row) => {
      const { totalSignals, buyCount, sellCount, holdCount, avgConfidence } = row.aggregateStats;
      return {
        strategyId: row.strategyId,
        strategyName: row.strategyName,
        signalCount: totalSignals,
        tradeDateCount: signal.history.data.groups.length,
        latestTradeDate: signal.history.data.groups[0].tradeDate,
        aggregateStats: {
          total: totalSignals,
          buyCount,
          sellCount,
          holdCount,
          avgConfidence,
          avgForwardReturn: null,
          avgExcessReturn: null,
        },
      };
    });
}

export const signalResponses: Record<string, (body: Query) => unknown> = {
  '/api/signal/history': history,
  '/api/signal/history/compare': compare,
};
