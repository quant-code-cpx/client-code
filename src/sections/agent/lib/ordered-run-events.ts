import type { AgentRunEvent } from '../state/agent-state.types';

export function sortedUniqueEvents(events: readonly AgentRunEvent[]): AgentRunEvent[] {
  const byId = new Map<string, AgentRunEvent>();
  let sorted = true;
  let previousSequence = Number.NEGATIVE_INFINITY;

  events.forEach((event) => {
    if (event.sequence < previousSequence) sorted = false;
    previousSequence = event.sequence;
    const previous = byId.get(event.eventId);
    if (previous && previous.sequence !== event.sequence) sorted = false;
    byId.set(event.eventId, event);
  });

  const unique = [...byId.values()];
  return sorted ? unique : unique.sort((left, right) => left.sequence - right.sequence);
}

export function mergeSortedEvents(
  current: readonly AgentRunEvent[],
  incoming: readonly AgentRunEvent[]
): AgentRunEvent[] {
  if (incoming.length === 0) return sortedUniqueEvents(current);
  if (current.length === 0) return sortedUniqueEvents(incoming);

  const next = sortedUniqueEvents(incoming);
  const nextById = new Map(next.map((event) => [event.eventId, event]));
  const base = sortedUniqueEvents(current).filter((event) => {
    const overlapping = nextById.get(event.eventId);
    if (!overlapping) return true;
    if (event.type === 'model.reasoning.delta' && overlapping.type === 'model.activity') {
      nextById.set(event.eventId, event);
    }
    return false;
  });
  const preferredNext = [...nextById.values()];
  const merged: AgentRunEvent[] = [];
  let baseIndex = 0;
  let nextIndex = 0;

  while (baseIndex < base.length || nextIndex < preferredNext.length) {
    const baseEvent = base[baseIndex];
    const nextEvent = preferredNext[nextIndex];
    if (
      nextEvent === undefined ||
      (baseEvent !== undefined && baseEvent.sequence <= nextEvent.sequence)
    ) {
      if (baseEvent !== undefined) merged.push(baseEvent);
      baseIndex += 1;
    } else {
      merged.push(nextEvent);
      nextIndex += 1;
    }
  }
  return merged;
}
