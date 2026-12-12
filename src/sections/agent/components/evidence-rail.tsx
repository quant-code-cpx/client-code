import type { DataProvenance as DataProvenanceValue } from 'src/types/agent/generated';

import { useMemo } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import { ChatMessageSources } from '@mui/x-chat/ChatMessageSources';

import { fDateTime } from 'src/utils/format-time';

import { Iconify } from 'src/components/iconify';

import { CitationItems } from './citation-list';
import { DataProvenance } from './data-provenance';
import { groupCitationSources } from '../lib/evidence-display';
import { parseSupportedMessageBlock } from '../lib/message-block-guards';

import type { AgentMessageEntity } from '../state/agent-state.types';

type EvidenceRailProps = {
  message: AgentMessageEntity;
  question?: string | null;
  historical?: boolean;
  drawer?: boolean;
  onClose?: () => void;
};

function collectProvenance(message: AgentMessageEntity): DataProvenanceValue[] {
  const items = message.contentBlocks.flatMap((input) => {
    const parsed = parseSupportedMessageBlock(input);
    if (!parsed.ok || !('provenance' in parsed.block) || !parsed.block.provenance) return [];
    return [parsed.block.provenance];
  });
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = JSON.stringify(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function EvidenceRail({
  message,
  question,
  historical = false,
  drawer = false,
  onClose,
}: EvidenceRailProps) {
  const provenance = useMemo(() => collectProvenance(message), [message]);
  const citationSourceCount = useMemo(
    () => groupCitationSources(message.citations).length,
    [message.citations]
  );

  return (
    <Box
      component="aside"
      aria-label="证据面板"
      sx={{
        width: drawer ? 1 : 320,
        minWidth: drawer ? 0 : 320,
        minHeight: 0,
        height: 1,
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'background.default',
        borderLeft: drawer ? 0 : 1,
        borderColor: 'divider',
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ minHeight: 64, px: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Iconify icon="solar:file-text-bold" width={19} />
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              引用与证据
            </Typography>
            <Typography
              variant="caption"
              sx={{ display: 'block', color: 'text.disabled', letterSpacing: 0.7 }}
            >
              {historical ? '历史回答' : '当前回答'} · V{message.version}
            </Typography>
          </Box>
        </Stack>
        {onClose ? (
          <Tooltip title="关闭证据面板">
            <IconButton aria-label="关闭证据面板" onClick={onClose}>
              <Iconify icon="solar:close-circle-bold" width={19} />
            </IconButton>
          </Tooltip>
        ) : null}
      </Stack>

      <Box sx={{ minHeight: 0, flex: 1, overflowY: 'auto', p: 2 }}>
        <Typography variant="body2" sx={{ mb: 1.5, overflowWrap: 'anywhere' }}>
          {question
            ? question.length > 80
              ? `${question.slice(0, 80)}…`
              : question
            : fDateTime(message.createdAt)}
        </Typography>
        {message.citations.length ? (
          <ChatMessageSources
            label={`${citationSourceCount} 项已关联证据来源`}
            sx={{
              mt: 0,
              gap: 1,
              '& .MuiChatMessageSources-label': {
                color: 'text.primary',
                fontWeight: 500,
              },
              '& .MuiChatMessageSources-list': { gap: 1 },
            }}
          >
            <CitationItems
              citations={message.citations}
              variant="rail"
              idPrefix="evidence-citation"
            />
          </ChatMessageSources>
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            本次回答暂无引用
          </Typography>
        )}

        {provenance.length > 0 ? (
          <Box component="section" aria-label="数据口径" sx={{ mt: 3 }}>
            <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 1 }}>
              <Iconify icon="solar:layers-bold" width={18} />
              <Typography variant="subtitle2" sx={{ fontWeight: 500 }}>
                数据口径 / Provenance
              </Typography>
            </Stack>
            <Stack spacing={1.5} divider={<Divider flexItem />}>
              {provenance.map((item, index) => (
                <DataProvenance key={`${item.sourceType}-${index}`} provenance={item} />
              ))}
            </Stack>
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}
