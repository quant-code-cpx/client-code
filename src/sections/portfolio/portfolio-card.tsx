import type { MouseEvent } from 'react';
import type { PortfolioListItem } from 'src/api/portfolio';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Menu from '@mui/material/Menu';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import CardActionArea from '@mui/material/CardActionArea';

import { RouterLink } from 'src/routes/components';

import { fDate } from 'src/utils/format-time';
import { fNullableCurrency, fPortfolioUpdatedAt } from 'src/utils/format-portfolio';

import { Label } from 'src/components/label';
import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------

interface PortfolioCardProps {
  portfolio: PortfolioListItem;
  onEdit: (portfolio: PortfolioListItem) => void;
  onDelete: (portfolio: PortfolioListItem) => void;
}

export function PortfolioCard({ portfolio, onEdit, onDelete }: PortfolioCardProps) {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const isArchived = Boolean(portfolio.isArchived);
  const accentColor = isArchived ? 'text.disabled' : 'info.main';
  const updatedAt = portfolio.lastUpdated ?? portfolio.updatedAt ?? portfolio.createdAt;
  const portfolioPath = `/portfolio/${portfolio.id}`;

  const handleMenuOpen = (event: MouseEvent<HTMLElement>) => {
    setMenuAnchor(event.currentTarget);
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
  };

  return (
    <Card
      sx={{
        height: '100%',
        display: 'flex',
        borderLeft: 2,
        overflow: 'hidden',
        flexDirection: 'column',
        borderLeftColor: accentColor,
        opacity: isArchived ? 0.68 : 1,
        '& .portfolio-card-main-link:focus-visible': (theme) => ({
          outline: `2px solid ${theme.palette.primary.main}`,
          outlineOffset: -2,
        }),
      }}
    >
      <Box sx={{ display: 'flex', flex: 1, alignItems: 'stretch' }}>
        <CardActionArea
          className="portfolio-card-main-link"
          component={RouterLink}
          href={portfolioPath}
          aria-label={`查看投资组合 ${portfolio.name} 的详情`}
          sx={{ display: 'flex', flex: 1, alignItems: 'stretch', textAlign: 'left' }}
        >
          <CardContent
            sx={{ flex: 1, pb: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}
          >
            <Stack direction="row" alignItems="flex-start" spacing={1}>
              <Box sx={{ minWidth: 0 }}>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                  <Typography
                    variant="subtitle1"
                    sx={{
                      minWidth: 0,
                      overflow: 'hidden',
                      display: '-webkit-box',
                      WebkitLineClamp: 1,
                      WebkitBoxOrient: 'vertical',
                    }}
                  >
                    {portfolio.name}
                  </Typography>
                  <Label color="info" variant="soft">
                    研究
                  </Label>
                </Stack>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {isArchived ? '已归档' : `${fPortfolioUpdatedAt(updatedAt)} 更新`}
                </Typography>
              </Box>
            </Stack>

            {portfolio.description && (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{
                  mt: 1.5,
                  overflow: 'hidden',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                }}
              >
                {portfolio.description}
              </Typography>
            )}

            <Stack
              direction="row"
              spacing={2}
              useFlexGap
              sx={{
                mt: 'auto',
                pt: 2,
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                flexWrap: 'wrap',
              }}
            >
              <Box>
                <Typography variant="caption" color="text.secondary">
                  初始资金
                </Typography>
                <Typography
                  variant="h5"
                  component="p"
                  sx={{ fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}
                >
                  {fNullableCurrency(portfolio.initialCash)}
                </Typography>
              </Box>
              <Box sx={{ textAlign: 'right' }}>
                <Typography variant="caption" color="text.secondary">
                  持仓数量
                </Typography>
                <Typography variant="h5" component="p" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {portfolio.holdingCount} 只
                </Typography>
              </Box>
            </Stack>
          </CardContent>
        </CardActionArea>

        <Box sx={{ pt: 1, pr: 1 }}>
          <Tooltip title="更多操作">
            <IconButton size="small" aria-label="更多操作" onClick={handleMenuOpen}>
              <Iconify icon="solar:menu-dots-bold" width={20} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      <CardActions sx={{ pt: 0, justifyContent: 'space-between' }}>
        <Button component={RouterLink} href={portfolioPath} size="small">
          查看详情
        </Button>
        <Typography variant="caption" sx={{ color: 'text.secondary', pr: 1 }}>
          创建于 {fDate(portfolio.createdAt, 'YYYY-MM-DD')}
        </Typography>
      </CardActions>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={handleMenuClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem
          onClick={() => {
            handleMenuClose();
            onEdit(portfolio);
          }}
        >
          <Iconify icon="solar:pen-bold" width={16} sx={{ mr: 1 }} />
          编辑
        </MenuItem>
        <MenuItem disabled>
          <Iconify icon="solar:copy-bold" width={16} sx={{ mr: 1 }} />
          复制（待后端）
        </MenuItem>
        <MenuItem disabled>
          <Iconify icon="solar:archive-bold" width={16} sx={{ mr: 1 }} />
          归档（待后端）
        </MenuItem>
        <Divider />
        <MenuItem
          onClick={() => {
            handleMenuClose();
            onDelete(portfolio);
          }}
          sx={{ color: 'error.main' }}
        >
          <Iconify icon="solar:trash-bin-trash-bold" width={16} sx={{ mr: 1 }} />
          删除
        </MenuItem>
      </Menu>
    </Card>
  );
}
