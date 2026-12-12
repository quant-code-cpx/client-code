import { readFileSync } from 'node:fs';

import type stock from '../../src/mocks/data/stock.json';
import type screener from '../../src/mocks/data/screener.json';
import type portfolio from '../../src/mocks/data/portfolio.json';

type Samples = {
  stock: typeof stock;
  screener: typeof screener;
  portfolio: typeof portfolio;
};

export function readSample<K extends keyof Samples>(name: K): Samples[K] {
  const url = new URL('../../src/mocks/data/' + name + '.json', import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8'));
}
