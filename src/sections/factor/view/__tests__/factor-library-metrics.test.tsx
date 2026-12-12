import type { ReactNode } from 'react';
import type { FactorDef } from 'src/api/factor';

import { screen, within } from '@testing-library/react';

import { apiClient } from 'src/api/client';
import { factorApi } from 'src/api/factor';
import { renderWithProviders } from 'src/test/test-utils';

import { resolveFactorStatus } from '../../constants';
import { FactorLibraryView } from '../factor-library-view';
import { fmtDate, fmtPercent, compareFactors } from '../../library/factor-library-metrics';

vi.mock('src/components/scrollbar', () => ({
  Scrollbar: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const base: FactorDef = {
  name: 'one',
  label: '因子甲',
  id: 'id1',
  isBuiltin: true,
  category: 'SIZE',
  sourceType: 'FIELD_REF',
};
const sample = {
  ...base,
  coverageRate: 0.81,
  latestDate: '20260810',
  staleDays: 0,
  status: 'HEALTHY',
};
const empty = {
  ...base,
  id: 'id2',
  name: 'two',
  label: '因子乙',
  coverageRate: null,
  latestDate: null,
  staleDays: null,
};
const zero = { ...base, id: 'id3', name: 'three', label: '因子丙', coverageRate: 0 };
const data = { categories: [{ category: 'SIZE', label: '规模', factors: [sample, empty, zero] }] };

const post = vi.spyOn(apiClient, 'post');
beforeEach(() => {
  post.mockReset();
});

it('列表接口保留真实 0、null 与缺失字段，顶层字段覆盖历史摘要并透传 signal', async () => {
  post.mockResolvedValueOnce({
    categories: [
      {
        factors: [
          sample,
          zero,
          { ...empty, summary: { coverage: 0.8, latencyDays: 5, lastComputeDate: '20240101' } },
          base,
          { ...base, summary: { ic10d: 0, coverage: 0.1 } },
        ],
      },
    ],
  });
  const { signal } = new AbortController();
  const result = await factorApi.library({ status: 'HEALTHY', sortBy: 'coverageRate' }, signal);
  expect(post).toHaveBeenCalledWith(
    '/api/factor/library',
    { status: 'HEALTHY', sortBy: 'coverageRate' },
    signal
  );
  expect(result.categories[0].factors.map((item) => item.summary)).toStrictEqual([
    { coverage: 0.81, lastComputeDate: '20260810', latencyDays: 0 },
    { coverage: 0 },
    { coverage: null, lastComputeDate: null, latencyDays: null },
    undefined,
    { ic10d: 0, coverage: 0.1 },
  ]);
  expect(fmtPercent(0)).toBe('0%');
  expect(fmtPercent(null)).toBe('—');
  expect(fmtDate(null)).toBe('—');
  expect(fmtDate('20260230')).toBe('—');
});

it('卡片、表格和抽屉统一展示覆盖度与交易日，80% 筛选保留 81%，无 IC 的旧链接不会排除记录', async () => {
  post.mockResolvedValueOnce(data);
  const { user } = renderWithProviders(<FactorLibraryView />, {
    initialEntries: ['/factor/library?covMin=0.8&icMin=0.1&sb=ir'],
  });
  expect(await screen.findByText('81%')).toBeInTheDocument();
  expect(screen.getByText('2026-08-10')).toBeInTheDocument();
  expect(screen.queryByText('因子乙')).toBeNull();
  expect(screen.queryByText('因子丙')).toBeNull();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(screen.getByRole('heading', { name: '因子库', level: 1 })).toBeInTheDocument();
  expect(screen.queryByRole('slider', { name: /IC/ })).toBeNull();
  expect(screen.getByRole('combobox', { name: '排序' })).toHaveTextContent('覆盖度');
  await user.click(screen.getByRole('button', { name: '表格视图' }));
  const row = within(await screen.findByRole('link', { name: /打开因子 因子甲/ }));
  expect(row.getByText('81%')).toBeInTheDocument();
  expect(row.getByText('2026-08-10')).toBeInTheDocument();
  await user.click(row.getByRole('button', { name: '详情' }));
  const drawer = (await screen.findByText('质量摘要')).parentElement!;
  expect(within(drawer).getByText('81%')).toBeInTheDocument();
  expect(within(drawer).getByText('2026-08-10')).toBeInTheDocument();
});

it.each(['ic10d', 'ir', 'coverage'] as const)('按 %s 双向排序空值置尾，同值保序', (key) => {
  const items = [null, 0, 0.81, 0, key === 'coverage' ? 0.1 : -1, undefined, NaN].map(
    (value, i) => ({ ...base, id: String(i), summary: { [key]: value } })
  );
  const ids = (order: 'asc' | 'desc') =>
    [...items].sort((a, b) => compareFactors(a, b, key, order)).map((item) => item.id);
  expect(ids('asc')).toEqual([
    ...(key === 'coverage' ? ['1', '3', '4'] : ['4', '1', '3']),
    '2',
    '0',
    '5',
    '6',
  ]);
  expect(ids('desc')).toEqual([
    '2',
    ...(key === 'coverage' ? ['4', '1', '3'] : ['1', '3', '4']),
    '0',
    '5',
    '6',
  ]);
});

it('交易日升降序均将缺失和无效日期置尾', () => {
  const rows = [null, '20260801', '20260810', ''].map((date, i) => ({
    ...base,
    id: i.toString(),
    summary: { lastComputeDate: date },
  }));
  const ids = (order: 'asc' | 'desc') =>
    [...rows].sort((a, b) => compareFactors(a, b, 'lastComputeDate', order)).map((item) => item.id);
  expect(ids('asc')).toEqual(['1', '2', '0', '3']);
  expect(ids('desc')).toEqual(['2', '1', '0', '3']);
});

it('已禁用优先于已有快照，延迟缺失不能推导为新鲜', () => {
  expect(resolveFactorStatus({ ...base, isEnabled: false, status: 'HEALTHY' })).toBe('DISABLED');
  expect(
    resolveFactorStatus({ ...base, summary: { lastComputeDate: '20260810', latencyDays: null } })
  ).toBeUndefined();
  expect(
    resolveFactorStatus({ ...base, summary: { lastComputeDate: '20260810', latencyDays: 0 } })
  ).toBe('FRESH');
});
