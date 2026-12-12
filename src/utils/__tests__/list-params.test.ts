import { parseListPage, parseListOption, parseListPageSize } from '../list-params';

it.each([
  null,
  '',
  ' ',
  '0',
  '-1',
  '0.5',
  '1.5',
  'NaN',
  'Infinity',
  '1e2',
  '0x10',
  '9007199254740992',
])('无效列表页码 %s 使用指定回退值', (raw) => {
  expect(parseListPage(raw)).toBe(1);
  expect(parseListPage(raw, 0)).toBe(0);
});

it('允许合法的旧页码，并独立应用端点上限、每页条数和枚举约束', () => {
  expect(parseListPage('0012', 1, 12)).toBe(12);
  expect(parseListPage('13', 1, 12)).toBe(1);
  expect(parseListPageSize('10', [10, 20, 50], 20)).toBe(10);
  expect(parseListPageSize('11', [10, 20, 50], 20)).toBe(20);
  expect(parseListOption('asc', ['asc', 'desc'], 'desc')).toBe('asc');
  expect(parseListOption('unknown', ['asc', 'desc'], 'desc')).toBe('desc');
});
