import type { StockSDK, SimpleQuote, TodayTimelineResponse } from 'stock-sdk';

import { toSdkCode } from 'src/utils/stock-code';

export type { SimpleQuote, TodayTimelineResponse };

// 浏览器端已有的实时行情源。报价和分时共享懒加载客户端，不缓存行情本身。
let client: Promise<StockSDK> | undefined;

function getClient() {
  client ??= import('stock-sdk')
    .then(({ StockSDK: Client }) => new Client())
    .catch((error) => {
      client = undefined;
      throw error;
    });
  return client;
}

export async function fetchSimpleQuote(tsCode: string): Promise<SimpleQuote | null> {
  const code = toSdkCode(tsCode);
  if (!code) return null;
  const sdk = await getClient();
  const quotes = await sdk.getSimpleQuotes([code]);
  return quotes?.[0] ?? null;
}

export async function fetchTodayTimeline(tsCode: string): Promise<TodayTimelineResponse> {
  const code = toSdkCode(tsCode);
  if (!code) throw new Error('无法识别股票代码');
  const sdk = await getClient();
  return sdk.getTodayTimeline(code);
}
