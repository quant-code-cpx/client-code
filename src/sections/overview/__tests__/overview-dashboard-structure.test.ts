import { existsSync, readFileSync } from 'node:fs';

const viewPath = 'src/sections/overview/view/overview-dashboard-view.tsx';
const movedComponents = [
  'src/sections/overview/dashboard-portfolio-glance.tsx',
  'src/sections/overview/dashboard-recent-backtests.tsx',
  'src/sections/overview/dashboard-recent-reports.tsx',
];

describe('首页结构白名单', () => {
  const current = readFileSync(viewPath, 'utf8');
  it('指数先于导航，数据面板保持刷新与权限配置', () => {
    expect(componentMounts(current)).toEqual([
      ['DashboardMarketPulse', 'refreshKey={refreshKey}'],
      ['DashboardQuickNav', ''],
      [
        'DashboardMarketTemperature',
        'refreshKey={refreshKey} onTradeDateResolved={handleTradeDateResolved}',
      ],
      ['DashboardCapitalRadar', 'refreshKey={refreshKey}'],
      ['DashboardSignalCenter', 'refreshKey={refreshKey}'],
      ['DashboardSectorWind', 'refreshKey={refreshKey}'],
      ['DashboardMainFlowRanking', 'refreshKey={refreshKey}'],
      ['DashboardNewsHighlights', 'refreshKey={refreshKey}'],
      ['DashboardSystemStatus', ''],
    ]);
    expect(current).toContain('{isAdmin && (');
    expect(current).toContain('<DashboardSystemStatus />');
  });

  it('页头刷新文案、回调和交易日期回传保持冻结', () => {
    expect(current).toContain(
      'const handleRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);'
    );
    expect(current).toContain(
      '<Tooltip title="刷新全部数据">\n          <IconButton size="small" onClick={handleRefresh} aria-label="刷新全部数据">'
    );
    expect(current).toContain('onTradeDateResolved={handleTradeDateResolved}');
  });

  it('三个移出组件只取消首页挂载，源文件仍然存在', () => {
    expect(movedComponents.map(existsSync)).toEqual([true, true, true]);
    expect(current).not.toMatch(/Dashboard(?:PortfolioGlance|RecentBacktests|RecentReports)/);
  });
});

function componentMounts(source: string): string[][] {
  return [...source.matchAll(/<(Dashboard[A-Za-z]+)([\s\S]*?)\s*\/>/g)]
    .filter((match) => match[1] !== 'DashboardContent')
    .map((match) => [match[1], match[2].replace(/\s+/g, ' ').trim()]);
}
