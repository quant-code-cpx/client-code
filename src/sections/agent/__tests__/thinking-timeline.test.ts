import { AGENT_EVENT_FIXTURES } from 'src/types/agent/generated';

import { createTimelineProjector } from '../lib/thinking-timeline';
import { thinkingSuffix, appendThinkingEvent } from '../lib/thinking-history';

import type { ThinkingHistory } from '../lib/thinking-history';
import type { AgentRunEvent, AgentReasoningDeltaEvent } from '../state/agent-state.types';

const fixture = AGENT_EVENT_FIXTURES.find(
  (item) => item.type === 'model.reasoning.delta'
) as AgentReasoningDeltaEvent;
function reasoning(sequence: number, delta = '研'): AgentReasoningDeltaEvent {
  return { ...fixture, sequence, eventId: 'id' + sequence, payload: { ...fixture.payload, delta } };
}

describe('分块思考记录与增量时间线', () => {
  it.each([1000, 10000])('%i 个片段的每轮投影只读取新增尾部，保留旧快照', (total) => {
    let log: ThinkingHistory | undefined;
    let previous: ThinkingHistory | undefined;
    let readCount = 0;
    const project = createTimelineProjector();
    const history: AgentRunEvent[] = [];
    const first = appendThinkingEvent(undefined, reasoning(1));
    log = first;
    const firstFrame = project(history, first);
    for (let sequence = 2; sequence <= total; sequence += 1) {
      log = appendThinkingEvent(log, reasoning(sequence));
      if (sequence % 25 === 0) {
        readCount += thinkingSuffix(log, previous)!.length;
        previous = log;
        const next = project(history, log);
        expect(next.labels).toBe(firstFrame.labels);
        expect(next.names).toBe(firstFrame.names);
      }
    }
    expect(readCount).toBe(total);
    expect(first.length).toBe(1);
    expect(firstFrame.timeline).toMatchObject([{ block: { text: '研' } }]);
    expect(project(history, log).timeline).toMatchObject([{ block: { text: '研'.repeat(total) } }]);
  });
  it('分页补齐、乱序重放和同 ID 内容覆盖后只保留按序拼接的正文', () => {
    const project = createTimelineProjector();
    let live = appendThinkingEvent(undefined, reasoning(3, '末'));
    let base = [reasoning(1, '首')];
    expect(project(base, live).timeline).toMatchObject([{ block: { text: '首末' } }]);
    live = appendThinkingEvent(live, reasoning(2, '中'));
    expect(project(base, live).timeline).toMatchObject([{ block: { text: '首中末' } }]);
    base = [reasoning(3, '旧'), reasoning(1, '首'), reasoning(2, '中')];
    live = appendThinkingEvent(live, reasoning(3, '尾'));
    expect(project(base, live).timeline).toMatchObject([{ block: { text: '首中尾' } }]);
    expect(
      project(base, appendThinkingEvent(undefined, reasoning(3, '换'))).timeline
    ).toMatchObject([{ block: { text: '首中换' } }]);
  });
  it('恰好填满一行后下一帧继续同一次推理，已满的行保持引用和计数', () => {
    const project = createTimelineProjector();
    const history: AgentRunEvent[] = [];
    const first = appendThinkingEvent(undefined, reasoning(1, '甲'.repeat(32768)));
    const initial = project(history, first);
    const result = project(history, appendThinkingEvent(first, reasoning(2, '乙')));
    expect(result.reasoningBlockCount).toBe(1);
    expect(result.timeline[0]).toBe(initial.timeline[0]);
    expect(result.timeline[1]).toMatchObject({ block: { text: '乙', continuation: true } });
  });

  it('跨块 UTF-16 字符和 continuation 行边界不会丢失文本或重复计数', () => {
    const project = createTimelineProjector();
    const history: AgentRunEvent[] = [];
    const first = appendThinkingEvent(undefined, reasoning(1, '中'.repeat(32767)));
    project(history, first);
    const second = appendThinkingEvent(first, reasoning(2, '🌏'[0]));
    project(history, second);
    const result = project(history, appendThinkingEvent(second, reasoning(3, '🌏'[1])));
    expect(result.reasoningBlockCount).toBe(1);
    expect(result.reasoningCharacterCount).toBe(32769);
    expect(result.timeline).toMatchObject([
      { block: { text: '中'.repeat(32767) } },
      { block: { text: '🌏', continuation: true } },
    ]);
  });
});
