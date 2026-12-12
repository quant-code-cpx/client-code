import { varAlpha } from 'minimal-shared/utils';

import Card from '@mui/material/Card';
import Table from '@mui/material/Table';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import TableContainer from '@mui/material/TableContainer';

import { Scrollbar } from 'src/components/scrollbar';

// ----------------------------------------------------------------------

const MONTH_LABELS = [
  '1月',
  '2月',
  '3月',
  '4月',
  '5月',
  '6月',
  '7月',
  '8月',
  '9月',
  '10月',
  '11月',
  '12月',
];

export type MonthlyReturns = Record<string, Record<string, number | null>>;
export function MonthlyReturnTable({ data: monthlyData }: { data: MonthlyReturns }) {
  const theme = useTheme();
  const years = Object.keys(monthlyData).sort();

  const getCellBg = (value: number | null | undefined): string => {
    if (!value) return 'transparent';
    // Positive: red tones; Negative: green tones (A-shares convention)
    const abs = Math.min(Math.abs(value), 0.15) / 0.15;
    if (value > 0) {
      const alpha = 0.1 + abs * 0.5;
      return varAlpha(theme.vars.palette.error.mainChannel, alpha);
    }
    const alpha = 0.1 + abs * 0.5;
    return varAlpha(theme.vars.palette.success.mainChannel, alpha);
  };

  if (years.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
          月收益热力表
        </Typography>

        <Scrollbar>
          <TableContainer>
            <Table size="small" aria-label="月收益热力表">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, minWidth: 60 }}>年份</TableCell>
                  {MONTH_LABELS.map((m) => (
                    <TableCell key={m} align="center" sx={{ minWidth: 52 }}>
                      {m}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {years.map((year) => (
                  <TableRow key={year}>
                    <TableCell sx={{ fontWeight: 600 }}>{year}</TableCell>
                    {Array.from({ length: 12 }, (_, i) => {
                      const month = String(i + 1).padStart(2, '0');
                      const value = monthlyData[year]?.[month];
                      const val = value != null && Number.isFinite(value) ? value : null;
                      return (
                        <TableCell
                          key={month}
                          align="center"
                          sx={{
                            bgcolor: getCellBg(val),
                            p: 0.5,
                          }}
                        >
                          {val != null ? (
                            <Typography
                              variant="caption"
                              sx={{
                                color:
                                  val === 0
                                    ? 'text.secondary'
                                    : val > 0
                                      ? 'error.dark'
                                      : 'success.dark',
                                fontWeight: 600,
                              }}
                            >
                              {val > 0 ? '+' : ''}
                              {(val * 100).toFixed(1)}%
                            </Typography>
                          ) : (
                            <Typography variant="caption" sx={{ color: 'text.disabled' }}>
                              -
                            </Typography>
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Scrollbar>
      </CardContent>
    </Card>
  );
}
