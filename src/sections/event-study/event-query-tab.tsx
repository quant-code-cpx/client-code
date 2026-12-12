import type { Dayjs } from 'dayjs';
import type { StockSearchItem } from 'src/api/stock';
import type { EventType, EventTypeItem } from 'src/api/event-study';

import { useId, useState } from 'react';

import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import InputLabel from '@mui/material/InputLabel';
import FormControl from '@mui/material/FormControl';
import TableContainer from '@mui/material/TableContainer';
import TablePagination from '@mui/material/TablePagination';

import { fDate } from 'src/utils/format-time';

import { queryEvents } from 'src/api/event-study';

import { DatePicker } from 'src/components/date-picker';
import { StockSearchAutocomplete } from 'src/components/stock-search-autocomplete';

import { DataState } from './_shared/data-state';
import { EVENT_TABLE_COLUMNS } from './constants';
import { useEventPage } from './_shared/use-event-page';
import { EventDetailDrawer } from './_shared/event-detail-drawer';

// ----------------------------------------------------------------------

const DATE_FIELDS = new Set([
  'annDate',
  'endDate',
  'exDate',
  'floatDate',
  'expDate',
  'actualDate',
  'eventDate',
]);

function formatEventCell(value: unknown, field: string): string {
  if (value === null || value === undefined || value === '') return '-';
  if (DATE_FIELDS.has(field) && typeof value === 'string') {
    return fDate(value) || String(value);
  }
  return String(value);
}

type Props = {
  eventTypes: EventTypeItem[];
};

export function EventQueryTab({ eventTypes }: Props) {
  const [eventType, setEventType] = useState<EventType | ''>('');
  const [selectedStock, setSelectedStock] = useState<StockSearchItem | null>(null);
  const [startDate, setStartDate] = useState<Dayjs | null>(null);
  const [endDate, setEndDate] = useState<Dayjs | null>(null);
  const eventLabel = useId();
  const { result, loading, error, page, pageSize, setPage, setPageSize, submit, reload } =
    useEventPage(queryEvents, null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerRow, setDrawerRow] = useState<Record<string, unknown> | null>(null);

  const columns = eventType ? EVENT_TABLE_COLUMNS[eventType] : [];
  const handleQuery = () => {
    if (!eventType) return;
    submit({
      eventType,
      tsCode: selectedStock?.tsCode || undefined,
      startDate: startDate?.format('YYYYMMDD'),
      endDate: endDate?.format('YYYYMMDD'),
    });
  };

  const handleRowClick = (row: Record<string, unknown>) => {
    setDrawerRow(row);
    setDrawerOpen(true);
  };

  return (
    <Stack spacing={3}>
      <Card sx={{ p: 3 }}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <FormControl fullWidth size="small">
              <InputLabel id={eventLabel}>事件类型 *</InputLabel>
              <Select
                labelId={eventLabel}
                value={eventType}
                label="事件类型 *"
                onChange={(e) => {
                  setEventType(e.target.value as EventType);
                  submit(null);
                  setDrawerOpen(false);
                  setDrawerRow(null);
                }}
              >
                {eventTypes.map((et) => (
                  <MenuItem key={et.type} value={et.type}>
                    {et.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <StockSearchAutocomplete
              label="股票代码"
              value={selectedStock}
              onChange={(item) => setSelectedStock(item)}
              fullWidth
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <DatePicker
              label="开始日期"
              value={startDate}
              onChange={(v) => setStartDate(v)}
              slotProps={{
                textField: { fullWidth: true },
              }}
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <DatePicker
              label="结束日期"
              value={endDate}
              onChange={(v) => setEndDate(v)}
              slotProps={{
                textField: { fullWidth: true },
              }}
            />
          </Grid>

          <Grid size={{ xs: 12, sm: 12, md: 12 }}>
            <Stack direction="row" justifyContent="flex-end">
              <Button variant="contained" disabled={!eventType || loading} onClick={handleQuery}>
                查询
              </Button>
            </Stack>
          </Grid>
        </Grid>
      </Card>

      <Card>
        <DataState
          loading={loading}
          error={error}
          onRetry={reload}
          empty={!result?.items.length}
          emptyText={!result ? '请选择事件类型后点击查询' : '暂无匹配的事件记录'}
        >
          {result ? (
            <>
              <TableContainer>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      {columns.map((col) => (
                        <TableCell key={col.field} sx={{ minWidth: col.width ?? 100 }}>
                          {col.headerName}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {result.items.map((row, idx) => (
                      <TableRow
                        key={idx}
                        hover
                        role="button"
                        tabIndex={0}
                        aria-label={`查看第 ${idx + 1} 条事件详情`}
                        sx={{
                          cursor: 'pointer',
                          '&:focus-visible': {
                            outline: '2px solid',
                            outlineColor: 'primary.main',
                            outlineOffset: -2,
                          },
                        }}
                        onClick={() => handleRowClick(row)}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter' && event.key !== ' ') return;
                          event.preventDefault();
                          handleRowClick(row);
                        }}
                      >
                        {columns.map((col) => (
                          <TableCell key={col.field}>
                            {formatEventCell(row[col.field], col.field)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>

              <TablePagination
                component="div"
                count={result.total}
                page={page}
                rowsPerPage={pageSize}
                rowsPerPageOptions={[20, 50, 100]}
                onPageChange={(_, next) => setPage(next)}
                onRowsPerPageChange={(event) => setPageSize(Number(event.target.value))}
                labelRowsPerPage="每页行数"
              />
            </>
          ) : null}
        </DataState>
      </Card>

      <EventDetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        eventType={eventType}
        detail={drawerRow}
      />
    </Stack>
  );
}
