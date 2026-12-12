import { agentApi } from 'src/api/agent';

import { parseAgentSseEvent } from 'src/types/agent/generated';

import { useRunHistory, type HistorySource } from './use-run-history';
import { AGENT_THINKING_EVENT_TYPES } from '../state/agent-state.types';
import { mergeSortedEvents, sortedUniqueEvents } from '../lib/ordered-run-events';

import type { AgentRunEvent } from '../state/agent-state.types';

const PAGE_SIZE = 100;

type RunEventPage = {
  items: AgentRunEvent[];
  nextAfterSequence: number | null;
};

function isRecord(input: unknown): input is Record<string, unknown> {
  return input !== null && typeof input === 'object' && !Array.isArray(input);
}

function eventPage(input: unknown): RunEventPage {
  if (!isRecord(input) || !Array.isArray(input.items)) {
    throw new Error('Run 事件历史响应无效');
  }
  const { nextAfterSequence } = input;
  if (
    nextAfterSequence !== null &&
    (typeof nextAfterSequence !== 'number' ||
      !Number.isSafeInteger(nextAfterSequence) ||
      nextAfterSequence < 1)
  ) {
    throw new Error('Run 事件历史游标无效');
  }
  return {
    items: input.items.map(parseAgentSseEvent),
    nextAfterSequence,
  };
}

function appendEventPage(
  ordered: AgentRunEvent[],
  byId: Map<string, AgentRunEvent>,
  pageItems: readonly AgentRunEvent[]
): AgentRunEvent[] {
  const additions = sortedUniqueEvents(pageItems).filter((event) => {
    if (byId.has(event.eventId)) return false;
    byId.set(event.eventId, event);
    return true;
  });
  if (additions.length === 0) return ordered;

  const lastSequence = ordered.at(-1)?.sequence ?? Number.NEGATIVE_INFINITY;
  if ((additions[0]?.sequence ?? lastSequence) >= lastSequence) {
    ordered.push(...additions);
    return ordered;
  }
  return mergeSortedEvents(ordered, additions);
}

const events: HistorySource<AgentRunEvent, number> = {
  initial: 0,
  error: 'Run 事件历史加载失败',
  advances: (current, next) => next > current,
  async read(runId, afterSequence, signal) {
    const page = eventPage(
      await agentApi.listRunEvents(
        { runId, afterSequence, limit: PAGE_SIZE, eventTypes: [...AGENT_THINKING_EVENT_TYPES] },
        signal
      )
    );
    return { items: page.items, next: page.nextAfterSequence };
  },
  collect(initial) {
    let items = [...initial];
    const byId = new Map(items.map((item) => [item.eventId, item]));
    return {
      append(incoming) {
        const length = items.length;
        items = appendEventPage(items, byId, incoming);
        return length !== items.length;
      },
      snapshot: () => [...items],
    };
  },
};
export function useAgentRunEvents(
  runId: string | null | undefined,
  statusVersion: number | null | undefined,
  enabled: boolean
) {
  const { cursor, ...state } = useRunHistory(events, runId, statusVersion, enabled);
  return { ...state, nextAfterSequence: cursor };
}
