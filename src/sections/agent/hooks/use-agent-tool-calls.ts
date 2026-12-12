import type { AgentResponse } from 'src/api/agent';

import { agentApi } from 'src/api/agent';

import { useRunHistory, type HistorySource } from './use-run-history';

export type AgentToolCall = AgentResponse<'/agent/runs/tool-calls/list'>['items'][number];

type ToolCallLoadState = {
  items: AgentToolCall[];
  loading: boolean;
  error: string | null;
  partial: boolean;
};

const PAGE_SIZE = 100;

const tools: HistorySource<AgentToolCall, string | null> = {
  initial: null,
  error: 'Tool 摘要加载失败',
  async read(runId, cursor, signal) {
    const { items, nextCursor } = await agentApi.listToolCalls(
      { runId, cursor, limit: PAGE_SIZE, includePayload: false },
      signal
    );
    if (nextCursor !== null && (typeof nextCursor !== 'string' || nextCursor.trim().length === 0))
      throw new Error('Tool 调用历史游标无效');
    return { items, next: nextCursor };
  },
  collect(initial) {
    const byId = new Map(initial.map((item) => [item.toolCallId, item]));
    return {
      append(items) {
        items.forEach((item) => byId.set(item.toolCallId, item));
        return items.length > 0;
      },
      snapshot: () => [...byId.values()],
    };
  },
};

export function useAgentToolCalls(
  runId: string | null | undefined,
  statusVersion: number | null | undefined,
  enabled: boolean
): ToolCallLoadState {
  return useRunHistory(tools, runId, statusVersion, enabled);
}
