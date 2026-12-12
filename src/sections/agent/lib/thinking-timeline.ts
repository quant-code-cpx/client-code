import { toolDisplayLabel } from './evidence-display';
import { projectModelEvent } from './model-diagnostic';
import { mergeSortedEvents } from './ordered-run-events';
import { thinkingSuffix, type ThinkingHistory } from './thinking-history';
import { isAgentThinkingEvent, isAgentReasoningDeltaEvent } from '../state/agent-state.types';

import type { AgentRunEvent, AgentModelDiagnostic } from '../state/agent-state.types';

const MAX_REASONING_ROW_CHARACTERS = 32 * 1024;
type ReasoningBlock = {
  key: string;
  modelCallId: string;
  attempt: number;
  kind: 'FULL' | 'SUMMARY';
  text: string;
  firstSequence: number;
  lastSequence: number;
  occurredAt: string;
  continuation: boolean;
};

export type TimelineEntry =
  | { type: 'REASONING'; key: string; sequence: number; block: ReasoningBlock }
  | { type: 'EVENT'; key: string; sequence: number; event: AgentRunEvent };

type ReasoningDraft = Omit<ReasoningBlock, 'text'> & {
  parts: string[];
  characterCount: number;
};

type TimelineDraftEntry =
  | { type: 'REASONING'; key: string; sequence: number; block: ReasoningDraft }
  | { type: 'EVENT'; key: string; sequence: number; event: AgentRunEvent };

function codePointSafeSliceEnd(text: string, start: number, capacity: number) {
  let end = Math.min(text.length, start + capacity);
  if (end <= start) return end;
  // SSE 可能恰好把一对代理项拆到两个片段。当高代理位占满行尾时预留配对空间。
  if (end === text.length) {
    const code = text.charCodeAt(end - 1);
    return end - start === capacity && code >= 0xd800 && code <= 0xdbff ? end - 1 : end;
  }

  const previousCodeUnit = text.charCodeAt(end - 1);
  const nextCodeUnit = text.charCodeAt(end);
  const splitsSurrogatePair =
    previousCodeUnit >= 0xd800 &&
    previousCodeUnit <= 0xdbff &&
    nextCodeUnit >= 0xdc00 &&
    nextCodeUnit <= 0xdfff;
  if (splitsSurrogatePair) end -= 1;
  return end;
}

type Projection = {
  timeline: TimelineEntry[];
  reasoningBlockCount: number;
  reasoningCharacterCount: number;
  labels: Map<string, string>;
  names: Map<string, string>;
  diagnostics: AgentModelDiagnostic[];
};
export const EMPTY_TIMELINE: Projection = {
  timeline: [],
  reasoningBlockCount: 0,
  reasoningCharacterCount: 0,
  labels: new Map(),
  names: new Map(),
  diagnostics: [],
};

function appendTimeline(previous: Projection, events: AgentRunEvent[]): Projection {
  if (!events.length) return previous;
  let { reasoningBlockCount, reasoningCharacterCount, labels, names, diagnostics } = previous;
  const last = previous.timeline.at(-1);
  const reuseTail =
    last?.type === 'REASONING' &&
    isAgentReasoningDeltaEvent(events[0]) &&
    last.block.text.length < MAX_REASONING_ROW_CHARACTERS;
  const entries: TimelineDraftEntry[] = reuseTail
    ? [
        {
          ...last,
          block: {
            ...last.block,
            characterCount: last.block.text.length,
            parts: [last.block.text],
          },
        },
      ]
    : [];
  events.forEach((event) => {
    if (event.type === 'model.started') {
      if (labels === previous.labels) labels = new Map(labels);
      labels.set(event.payload.modelCallId, `${event.payload.model} · ${event.payload.provider}`);
    }
    if (event.type === 'tool.started') {
      if (names === previous.names) names = new Map(names);
      names.set(
        event.payload.toolCallId,
        toolDisplayLabel(event.payload.toolName, event.payload.toolDisplayName)
      );
    }
    diagnostics = projectModelEvent(diagnostics, event);
    if (isAgentReasoningDeltaEvent(event)) {
      reasoningCharacterCount += event.payload.delta.length;
      const groupingKey = `${event.payload.modelCallId}:${event.payload.attempt}:${event.payload.kind}`;
      let offset = 0;
      while (offset < event.payload.delta.length) {
        const tail = entries.at(-1);
        const canAppend =
          tail?.type === 'REASONING' &&
          tail.block.key === groupingKey &&
          tail.block.characterCount < MAX_REASONING_ROW_CHARACTERS;
        let targetBlock = canAppend ? tail : null;
        let remainingCapacity = canAppend
          ? MAX_REASONING_ROW_CHARACTERS - tail.block.characterCount
          : MAX_REASONING_ROW_CHARACTERS;
        let end = codePointSafeSliceEnd(event.payload.delta, offset, remainingCapacity);

        if (end === offset && targetBlock) {
          targetBlock = null;
          remainingCapacity = MAX_REASONING_ROW_CHARACTERS;
          end = codePointSafeSliceEnd(event.payload.delta, offset, remainingCapacity);
        }
        const part = event.payload.delta.slice(offset, end);

        if (targetBlock?.type === 'REASONING') {
          targetBlock.block.parts.push(part);
          targetBlock.block.characterCount += part.length;
          targetBlock.block.lastSequence = event.sequence;
        } else {
          // 满行不再复制，但下一帧同一模型的首片段仍是该行的延续。
          const predecessor = tail ?? last;
          const continuation =
            predecessor?.type === 'REASONING' && predecessor.block.key === groupingKey;
          if (!continuation) reasoningBlockCount += 1;
          entries.push({
            type: 'REASONING',
            key: `reasoning:${event.eventId}:${offset}`,
            sequence: event.sequence,
            block: {
              key: groupingKey,
              modelCallId: event.payload.modelCallId,
              attempt: event.payload.attempt,
              kind: event.payload.kind,
              parts: [part],
              characterCount: part.length,
              firstSequence: event.sequence,
              lastSequence: event.sequence,
              occurredAt: event.occurredAt,
              continuation,
            },
          });
        }
        offset += part.length;
      }
      return;
    }
    if (isAgentThinkingEvent(event)) {
      entries.push({ type: 'EVENT', key: event.eventId, sequence: event.sequence, event });
    }
  });

  const changed: TimelineEntry[] = entries.map((entry) => {
    if (entry.type === 'EVENT') return entry;
    const { parts, ...block } = entry.block;
    return { ...entry, block: { ...block, text: parts.join('') } };
  });

  const timeline = previous.timeline.slice(0, previous.timeline.length - (reuseTail ? 1 : 0));
  for (const item of changed) timeline.push(item);
  return { timeline, reasoningBlockCount, reasoningCharacterCount, labels, names, diagnostics };
}

/** 每个面板独立维护增量索引。历史补齐、乱序或同 ID 覆盖时按冲突优先级重建。 */
export function createTimelineProjector() {
  let base: AgentRunEvent[] | undefined;
  let log: ThinkingHistory | undefined;
  let lastSequence = -Infinity;
  const seen = new Set<string>();
  let projection = EMPTY_TIMELINE;

  return (history: AgentRunEvent[], live?: ThinkingHistory) => {
    let next = base === history ? thinkingSuffix(live, log) : null;
    if (next) {
      for (const event of next) {
        if (event.sequence <= lastSequence || seen.has(event.eventId)) {
          next = null;
          break;
        }
        lastSequence = event.sequence;
        seen.add(event.eventId);
      }
    }
    if (next === null) {
      const all = mergeSortedEvents(history, thinkingSuffix(live) ?? []);
      seen.clear();
      for (const event of all) seen.add(event.eventId);
      lastSequence = all.at(-1)?.sequence ?? -Infinity;
      projection = appendTimeline(EMPTY_TIMELINE, all);
    } else {
      projection = appendTimeline(projection, next);
    }
    log = live;
    base = history;
    return projection;
  };
}
