import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';

import { ChartBlock } from './chart-block';
import { MarkdownBlock } from './markdown-block';
import { DataTableBlock } from './data-table-block';
import { RiskNoticeBlock } from './risk-notice-block';
import { StockKlineBlock } from './stock-kline-block';
import { BlockErrorBoundary } from './block-error-boundary';
import { FinancialMetricsBlock } from './financial-metrics-block';
import { parseSupportedMessageBlock } from '../../lib/message-block-guards';

import type { AgentMessageEntity } from '../../state/agent-state.types';
import type { SupportedMessageBlock } from '../../lib/message-block-guards';

export type BlockRenderContext = {
  messageId: string;
  runId?: string | null;
  streaming: boolean;
  richBlocksEnabled: boolean;
  citations: AgentMessageEntity['citations'];
};

type BlockRendererProps = {
  block: unknown;
  context: BlockRenderContext;
};

export function BlockRenderer({ block: input, context }: BlockRendererProps) {
  return <MessageBlocks blocks={[input]} context={context} />;
}

const RICH_BLOCK_LABELS = {
  TABLE: '表格',
  CHART: '图表',
  KLINE: 'K 线',
  FINANCIAL_METRICS: '财务指标',
};

export function MessageBlocks({
  blocks,
  context,
}: {
  blocks: unknown[];
  context: BlockRenderContext;
}) {
  return <ParsedMessageBlocks blocks={blocks.map(parseSupportedMessageBlock)} context={context} />;
}

export function ParsedMessageBlocks({
  blocks,
  context,
}: {
  blocks: ReturnType<typeof parseSupportedMessageBlock>[];
  context: BlockRenderContext;
}) {
  const hiddenLabels = new Set<string>();
  const content = blocks.map((parsed, index) => {
    if (!parsed.ok) {
      return (
        <Alert key={`invalid-${index}`} severity="warning">
          此内容块暂无法展示：{parsed.reason}。
        </Alert>
      );
    }

    const { block } = parsed;
    if (!context.richBlocksEnabled && block.type !== 'MARKDOWN' && block.type !== 'RISK_NOTICE') {
      hiddenLabels.add(RICH_BLOCK_LABELS[block.type]);
      return null;
    }
    return <SupportedBlock key={block.blockId} block={block} context={context} />;
  });

  return (
    <>
      {content}
      {hiddenLabels.size > 0 ? (
        <Alert severity="info">当前版本暂不显示{[...hiddenLabels].join('、')}。</Alert>
      ) : null}
    </>
  );
}

function SupportedBlock({
  block,
  context,
}: {
  block: SupportedMessageBlock;
  context: BlockRenderContext;
}) {
  let content: React.ReactNode;
  switch (block.type) {
    case 'MARKDOWN':
      content = <MarkdownBlock block={block} context={context} />;
      break;
    case 'TABLE':
      content = <DataTableBlock block={block} />;
      break;
    case 'CHART':
      content = <ChartBlock block={block} />;
      break;
    case 'KLINE':
      content = <StockKlineBlock block={block} />;
      break;
    case 'FINANCIAL_METRICS':
      content = <FinancialMetricsBlock block={block} />;
      break;
    case 'RISK_NOTICE':
      content = <RiskNoticeBlock block={block} />;
      break;
    default:
      content = <Alert severity="warning">此内容块类型暂不支持。</Alert>;
  }

  return (
    <BlockErrorBoundary blockId={block.blockId}>
      <Box
        component="section"
        data-block-type={block.type}
        sx={
          block.type === 'MARKDOWN'
            ? { p: 0, bgcolor: 'transparent' }
            : {
                p: { xs: 1.5, md: 2 },
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1.5,
                bgcolor: 'background.paper',
              }
        }
      >
        {content}
      </Box>
    </BlockErrorBoundary>
  );
}
