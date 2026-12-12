import { useState } from 'react';

import Menu from '@mui/material/Menu';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';

import { RouterLink } from 'src/routes/components';

import { Iconify, type IconifyProps } from 'src/components/iconify';

const NAV_ITEMS = [
  {
    icon: 'solar:star-bold',
    label: '自选股',
    path: '/research/watchlist',
  },
  {
    icon: 'solar:chart-2-bold',
    label: '市场概览',
    path: '/market/overview',
  },
  {
    icon: 'solar:widget-bold',
    label: '热力图',
    path: '/market/heatmap',
  },
  {
    icon: 'solar:filter-bold',
    label: '选股器',
    path: '/stock',
  },
  {
    icon: 'solar:playback-speed-bold',
    label: '回测工作台',
    path: '/backtest',
  },
  {
    icon: 'solar:layers-bold',
    label: '策略管理',
    path: '/strategy',
  },
  {
    icon: 'solar:graph-up-bold',
    label: '因子市场',
    path: '/factor/library',
  },
  {
    icon: 'solar:bell-bold',
    label: '预警监控',
    path: '/alert/price-rules',
  },
  {
    icon: 'solar:notebook-bookmark-bold',
    label: '研究笔记',
    path: '/research/notes',
  },
  {
    icon: 'solar:document-text-bold',
    label: '量化报告',
    path: '/research/report',
  },
  {
    icon: 'solar:shuffle-bold',
    label: '行业轮动',
    path: '/market/industry-rotation',
  },
  {
    icon: 'solar:calendar-bold',
    label: '事件日历',
    path: '/alert',
  },
] as const satisfies ReadonlyArray<{ icon: IconifyProps['icon']; label: string; path: string }>;

const VISIBLE_COUNT = 6;

export function DashboardQuickNav() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const closeMenu = () => setAnchor(null);

  return (
    <Stack
      component="nav"
      aria-label="快速导航"
      direction="row"
      alignItems="center"
      justifyContent="space-between"
      sx={{ gap: 0.5, py: 0.75, borderBottom: 1, borderColor: 'divider' }}
    >
      {NAV_ITEMS.slice(0, VISIBLE_COUNT).map((item) => (
        <Button
          key={item.path}
          component={RouterLink}
          href={item.path}
          color="inherit"
          aria-label={'前往' + item.label}
          startIcon={<Iconify icon={item.icon} width={18} sx={{ color: 'primary.main' }} />}
          sx={{ whiteSpace: 'nowrap', minWidth: 0, px: 1 }}
        >
          {item.label}
        </Button>
      ))}
      <Button
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        aria-controls={anchor ? 'more-market-links' : undefined}
        color="inherit"
        endIcon={<Iconify icon="solar:alt-arrow-down-bold" width={16} />}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        更多
      </Button>
      <Menu
        id="more-market-links"
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={closeMenu}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {NAV_ITEMS.slice(VISIBLE_COUNT).map((item) => (
          <MenuItem key={item.path} component={RouterLink} href={item.path} onClick={closeMenu}>
            <ListItemIcon>
              <Iconify icon={item.icon} width={18} />
            </ListItemIcon>
            {item.label}
          </MenuItem>
        ))}
      </Menu>
    </Stack>
  );
}
