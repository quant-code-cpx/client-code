import type { SubscriptionHitEvidence } from 'src/api/screener-subscription';

import Box from '@mui/material/Box';
import Table from '@mui/material/Table';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { fmtTradeDate } from 'src/utils/format-time';

import { describeStockFilter } from 'src/sections/stock-screener/screener-evidence';

import {
  signalEventLabels,
  factorOperatorLabels,
} from './rule-builder/subscription-rule-metric-helpers';

// ----------------------------------------------------------------------

type Props = { evidence: SubscriptionHitEvidence[] };

type EvidenceRow = {
  label: string;
  operator?: string;
  previousValue?: string;
  currentValue?: string | number | null;
  compareValue?: string | number | null;
};

function readings(values?: Record<string, number | string | boolean | null>) {
  return values
    ? Object.entries(values)
        .map(([field, value]) => `${field} ${value ?? '—'}`)
        .join('，') || undefined
    : undefined;
}

function evidenceRows({ details }: SubscriptionHitEvidence): EvidenceRow[] {
  if (details?.conditions?.length)
    return details.conditions.map((item) => ({
      label: item.label || item.factorId,
      operator: factorOperatorLabels[item.operator] ?? item.operator,
      currentValue: item.currentValue,
      compareValue: Array.isArray(item.compareValue)
        ? item.compareValue.join(' ~ ')
        : item.compareValue,
    }));
  if (details?.events?.length)
    return details.events.map((event) => ({
      label: event.evidence?.displayName ?? event.metricId,
      operator: signalEventLabels[event.eventType] ?? event.eventType,
      previousValue: readings(event.evidence?.previous),
      currentValue: readings(event.evidence?.current),
      compareValue: readings(event.evidence?.parameters),
    }));
  if (details?.filters && Object.keys(details.filters).length)
    return Object.entries(details.filters).map(([key, value]) => {
      const { label, target } = describeStockFilter(key, value);
      return { label, compareValue: target };
    });
  return [{ label: '—' }];
}

export function SubscriptionHitEvidenceTable({ evidence }: Props) {
  if (evidence.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        暂无命中证据。
      </Typography>
    );
  }

  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>股票</TableCell>
            <TableCell>指标</TableCell>
            <TableCell>比较 / 事件</TableCell>
            <TableCell>前值</TableCell>
            <TableCell>现值</TableCell>
            <TableCell>条件 / 参数</TableCell>
            <TableCell>命中原因</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {evidence.flatMap((item, index) =>
            evidenceRows(item).map((row, rowIndex) => (
              <TableRow key={`${item.tsCode}-${index}-${rowIndex}`}>
                <TableCell>
                  {item.tsCode}
                  {item.details?.eventTradeDate ? (
                    <Typography variant="caption" display="block">
                      {fmtTradeDate(item.details.eventTradeDate)}
                    </Typography>
                  ) : null}
                </TableCell>
                <TableCell>{row.label}</TableCell>
                <TableCell>{row.operator ?? '—'}</TableCell>
                <TableCell>{row.previousValue ?? '—'}</TableCell>
                <TableCell>{row.currentValue ?? '—'}</TableCell>
                <TableCell>{row.compareValue ?? '—'}</TableCell>
                <TableCell>
                  <Box sx={{ minWidth: 180 }}>{item.reason || '—'}</Box>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
