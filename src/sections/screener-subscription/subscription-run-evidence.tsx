import type {
  SubscriptionLog,
  ScreenerSubscription,
  SubscriptionLogResult,
  SubscriptionHitsResult,
} from 'src/api/screener-subscription';

import { useRef, useState, useEffect } from 'react';

import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import TablePagination from '@mui/material/TablePagination';

import { getSubscriptionHits, getSubscriptionLogs } from 'src/api/screener-subscription';

import { SubscriptionMatchPreview } from './subscription-match-preview';
import { SubscriptionHitEvidenceTable } from './subscription-hit-evidence';

type Result = NonNullable<ScreenerSubscription['lastRunResult']>;

function matchesRun(log: SubscriptionLog, result: Result) {
  if (!log.success || log.tradeDate !== result.tradeDate) return false;
  if (result.runKey) return log.runKey === result.runKey;
  // 早期记录没有 runKey，只关联日期、版本与计数相符的最近成功记录。
  return (
    (result.ruleVersion == null || log.ruleVersion === result.ruleVersion) &&
    log.matchCount === result.matchCount &&
    log.newEntryCount === result.newEntryCount &&
    log.exitCount === result.exitCount
  );
}

type Props = {
  subscriptionId: number;
  result: Result;
  firstPage: SubscriptionLogResult | null;
};

export function SubscriptionRunEvidence({ subscriptionId, result, firstPage }: Props) {
  const cached = firstPage?.logs.find((log) => matchesRun(log, result));
  const [resolved, setResolved] = useState<SubscriptionLog | null>(null);
  const [failure, setFailure] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!firstPage || cached) return undefined;
    let cancelled = false;
    // 多次跳过或失败可能将最近一次成功执行挤出首页，按执行标识查找，不读取历史表的当前页。
    async function locate() {
      setFailure('');
      try {
        let page = 1;
        do {
          const response = await getSubscriptionLogs(subscriptionId, page, 50);
          if (cancelled) return;
          const match = response.logs.find((log) => matchesRun(log, result));
          if (match) {
            setResolved(match);
            return;
          }
          if (
            !response.logs.length ||
            page * response.pageSize >= response.total ||
            response.page !== page
          )
            break;
          page += 1;
        } while (!cancelled);
        setFailure('未找到与本次执行相符的明细。');
      } catch {
        if (!cancelled) setFailure('执行明细加载失败。');
      }
    }
    void locate();
    return () => {
      cancelled = true;
    };
  }, [firstPage, cached, subscriptionId, result, retry]);

  const log = cached ?? resolved;
  if (!log)
    return failure ? (
      <Alert
        severity="warning"
        action={<Button onClick={() => setRetry((value) => value + 1)}>重试</Button>}
      >
        {failure}
      </Alert>
    ) : (
      <Skeleton height={56} />
    );
  return (
    <Stack spacing={1.5}>
      <SubscriptionMatchPreview newEntryCodes={log.newEntryCodes} exitCodes={log.exitCodes} />
      <RunHits key={log.id} subscriptionId={subscriptionId} logId={log.id} />
    </Stack>
  );
}

function RunHits({ subscriptionId, logId }: { subscriptionId: number; logId: number }) {
  const [result, setResult] = useState<SubscriptionHitsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current += 1;
    },
    []
  );
  const load = async (page = 1, pageSize = 20) => {
    const version = ++request.current;
    setLoading(true);
    setError('');
    try {
      const response =
        page === 1 && pageSize === 20
          ? await getSubscriptionHits(subscriptionId, logId)
          : await getSubscriptionHits(subscriptionId, logId, page, pageSize);
      if (request.current !== version) return;
      if (
        response.hits.some((hit) => hit.subscriptionId !== subscriptionId || hit.logId !== logId)
      ) {
        throw new Error('证据与当前执行记录不符，请重试。');
      }
      setResult(response);
    } catch (err) {
      if (request.current === version)
        setError(err instanceof Error ? err.message : '加载触发证据失败');
    } finally {
      if (request.current === version) setLoading(false);
    }
  };
  return (
    <Stack spacing={1.5}>
      <Button
        size="small"
        sx={{ alignSelf: 'flex-start' }}
        onClick={() => void load()}
        disabled={loading}
      >
        {loading ? '加载证据中…' : '查看触发证据'}
      </Button>
      {error && <Alert severity="warning">{error}</Alert>}
      {result && !loading && !error && (
        <>
          <Typography variant="subtitle2">触发证据共 {result.total} 条</Typography>
          <SubscriptionHitEvidenceTable evidence={result.hits.map((hit) => hit.evidence)} />
          {result.total > 10 && (
            <TablePagination
              component="div"
              count={result.total}
              rowsPerPage={result.pageSize}
              page={result.page - 1}
              rowsPerPageOptions={[10, 20, 50]}
              labelRowsPerPage="每页证据"
              labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
              onRowsPerPageChange={(event) => void load(1, Number(event.target.value))}
              onPageChange={(_, page) => void load(page + 1, result.pageSize)}
            />
          )}
        </>
      )}
    </Stack>
  );
}
