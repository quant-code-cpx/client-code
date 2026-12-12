import type { AgentThinkingEvent } from '../state/agent-state.types';

const CHUNK_SIZE = 64;
type Chunk = {
  previous: Chunk | null;
  items: readonly AgentThinkingEvent[];
};
export type ThinkingHistory = { length: number; tail: Chunk };

/** 持久化分块，只复制尚未填满的尾块。先前 reducer 快照仍可独立读取。 */
export function appendThinkingEvent(
  history: ThinkingHistory | undefined,
  event: AgentThinkingEvent
): ThinkingHistory {
  const tail = history?.tail;
  return {
    length: (history?.length ?? 0) + 1,
    tail:
      tail && tail.items.length < CHUNK_SIZE
        ? { previous: tail.previous, items: [...tail.items, event] }
        : { previous: tail ?? null, items: [event] },
  };
}

/** 检查增量起点仍属于上一轮的尾块；重置或覆盖时由调用方重新投影。 */
export function thinkingSuffix(
  history?: ThinkingHistory,
  previous?: ThinkingHistory
): AgentThinkingEvent[] | null {
  if (history === previous) return [];
  const count = previous?.length ?? 0;
  if (!history || history.length <= count) return null;
  const chunks: Chunk[] = [];
  let remaining = history.length;
  let chunk: Chunk | null = history.tail;
  while (chunk && remaining > count) {
    chunks.push(chunk);
    remaining -= chunk.items.length;
    chunk = chunk.previous;
  }
  const head = chunks.pop()!;
  const skip = count - remaining;
  if (
    previous &&
    (skip === 0
      ? chunk !== previous.tail
      : head.previous !== previous.tail.previous ||
        head.items[skip - 1] !== previous.tail.items.at(-1))
  )
    return null;
  const items = head.items.slice(skip);
  for (let i = chunks.length - 1; i >= 0; i -= 1) items.push(...chunks[i].items);
  return items;
}
