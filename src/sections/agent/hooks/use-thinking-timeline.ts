import { useRef, useState, useLayoutEffect } from 'react';

import { EMPTY_TIMELINE, createTimelineProjector } from '../lib/thinking-timeline';

import type { ThinkingHistory } from '../lib/thinking-history';
import type { AgentRunEvent } from '../state/agent-state.types';

export function useThinkingTimeline(
  history: AgentRunEvent[],
  live: ThinkingHistory | undefined,
  running: boolean
) {
  const [project] = useState(createTimelineProjector);
  const [value, setValue] = useState(EMPTY_TIMELINE);
  const latest = useRef(live);
  const frame = useRef<number | null>(null);
  useLayoutEffect(() => {
    latest.current = live;
  }, [live]);
  useLayoutEffect(() => {
    setValue(project(history, latest.current));
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [project, history, running]);
  useLayoutEffect(() => {
    if (!live || !running || frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      setValue(project(history, latest.current));
    });
  }, [history, project, live, running]);
  return value;
}
