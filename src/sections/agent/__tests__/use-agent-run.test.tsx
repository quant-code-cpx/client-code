import type { ReactNode } from 'react';
import type { AgentSseEvent } from 'src/types/agent/generated';
import type { StreamAgentRunOptions } from 'src/api/agent-stream';

import { MemoryRouter } from 'react-router';
import { act, waitFor, renderHook } from '@testing-library/react';

import { AgentClientError } from 'src/api/agent-error';

import { AGENT_EVENT_FIXTURES } from 'src/types/agent/generated';

import { useAgentRun } from '../hooks/use-agent-run';
import { AgentProvider, useAgentState, useAgentDispatch } from '../state/agent-provider';

import type { AgentReasoningDeltaEvent } from '../state/agent-state.types';

const mocks = vi.hoisted(() => ({
  sendMessage: vi.fn(),
  createConversation: vi.fn(),
  cancelRun: vi.fn(),
  regenerateMessage: vi.fn(),
  retryRun: vi.fn(),
  streamAgentRun: vi.fn(),
  getRunStatus: vi.fn(),
  getConversation: vi.fn(),
  adoptConversationBranch: vi.fn(),
  listMessages: vi.fn(),
}));

vi.mock('src/api/agent', () => ({
  agentApi: {
    sendMessage: mocks.sendMessage,
    createConversation: mocks.createConversation,
    cancelRun: mocks.cancelRun,
    regenerateMessage: mocks.regenerateMessage,
    retryRun: mocks.retryRun,
    getRunStatus: mocks.getRunStatus,
    getConversation: mocks.getConversation,
    adoptConversationBranch: mocks.adoptConversationBranch,
    listMessages: mocks.listMessages,
  },
}));
vi.mock('src/api/agent-stream', () => ({ streamAgentRun: mocks.streamAgentRun }));

function wrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter>
      <AgentProvider initialConversationId="cm_1">{children}</AgentProvider>
    </MemoryRouter>
  );
}

function newConversationWrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter>
      <AgentProvider initialConversationId={null}>{children}</AgentProvider>
    </MemoryRouter>
  );
}

function conversation() {
  return {
    conversationId: 'cm_1',
    title: '测试会话',
    status: 'ACTIVE' as const,
    modelPolicy: 'MANUAL' as const,
    preferredModel: 'gpt-5.6-sol',
    reasoningEffort: null,
    researchDepth: 'STANDARD' as const,
    answerDetail: 'STANDARD' as const,
    activeLeafMessageId: null,
    branchVersion: 0,
    messageCount: 0,
    lastMessageAt: '2026-07-20T01:00:00.000Z',
    createdAt: '2026-07-20T01:00:00.000Z',
    updatedAt: '2026-07-20T01:00:00.000Z',
    statusVersion: 1,
  };
}

function setupRunResponse() {
  mocks.sendMessage.mockResolvedValue({
    conversationId: 'cm_1',
    userMessageId: 'msg_user_1',
    assistantMessageId: 'msg_assistant_1',
    runId: 'run_1',
    runStatus: 'QUEUED',
    branchVersion: 0,
    streamEndpoint: '/api/agent/runs/events',
  });
  mocks.streamAgentRun.mockImplementation(
    (options: StreamAgentRunOptions) =>
      new Promise((resolve) => {
        options.signal?.addEventListener(
          'abort',
          () =>
            resolve({
              status: 'aborted',
              cursor: {
                runId: options.runId,
                lastAppliedSequence: 0,
                connectionGeneration: 1,
              },
              reconnects: 0,
            }),
          { once: true }
        );
      })
  );
}

function runningSnapshot(statusVersion = 2) {
  return {
    runId: 'run_1',
    conversationId: 'cm_1',
    status: 'RUNNING' as const,
    statusVersion,
    currentStep: null,
    wakeVersion: 0,
    recommendedActions: [],
    finalMessageId: null,
    latestEventSequence: statusVersion,
    canCancel: true,
    canRetry: false,
    retryDepth: 0,
    researchDepth: 'STANDARD' as const,
    answerDetail: 'STANDARD' as const,
    errorCode: null,
    errorMessage: null,
    queuedAt: '2026-07-20T01:00:01.000Z',
    startedAt: '2026-07-20T01:00:02.000Z',
    endedAt: null,
  };
}

function reasoningEvent(sequence: number): AgentReasoningDeltaEvent {
  return {
    schemaVersion: '1.0',
    eventId: `evt_reasoning_${sequence}`,
    sequence,
    type: 'model.reasoning.delta',
    runId: 'run_1',
    conversationId: 'cm_1',
    messageId: 'msg_assistant_1',
    occurredAt: '2026-08-16T01:00:00.000Z',
    traceId: 'trace_reasoning_1',
    payload: {
      modelCallId: 'model_call_1',
      attempt: 1,
      kind: 'FULL',
      delta: `推理片段 ${sequence}`,
    },
  };
}

function completedEvent(sequence: number): AgentSseEvent {
  const fixture = AGENT_EVENT_FIXTURES.find((event) => event.type === 'agent.completed');
  if (!fixture || fixture.type !== 'agent.completed')
    throw new Error('缺少 agent.completed fixture');
  return {
    ...fixture,
    eventId: `evt_completed_${sequence}`,
    sequence,
    runId: 'run_1',
    conversationId: 'cm_1',
    messageId: 'msg_assistant_1',
    payload: { ...fixture.payload, finalMessageId: 'msg_assistant_1' },
  };
}

function completedSnapshot(statusVersion = 4) {
  return {
    ...runningSnapshot(statusVersion),
    status: 'COMPLETED' as const,
    statusVersion,
    finalMessageId: 'msg_assistant_1',
    latestEventSequence: 1,
    canCancel: false,
    endedAt: '2026-08-16T01:00:05.000Z',
  };
}

function finalAssistantMessage() {
  return {
    messageId: 'msg_assistant_1',
    role: 'ASSISTANT' as const,
    status: 'COMPLETED' as const,
    contentText: '权威最终研究结论',
    contentBlocks: [],
    version: 2,
    parentMessageId: 'msg_user_1',
    modelName: 'gpt-5.6-sol',
    run: {
      runId: 'run_1',
      status: 'COMPLETED' as const,
      statusVersion: 4,
      endedAt: '2026-08-16T01:00:05.000Z',
    },
    citations: [
      {
        citationId: 'citation_1',
        blockId: 'markdown_1',
        claimKey: 'claim_1',
        conclusionLevel: 'FACT' as const,
        sourceType: 'DATABASE' as const,
        title: '行情数据库',
        canonicalUrl: null,
        publisher: 'Apex Quant',
        retrievedAt: '2026-08-16T01:00:04.000Z',
        locator: { factId: 'fact_1' },
      },
    ],
    createdAt: '2026-08-16T01:00:01.000Z',
    completedAt: '2026-08-16T01:00:05.000Z',
  };
}

function failedSnapshot(canRetry: boolean) {
  return {
    runId: 'run_failed',
    conversationId: 'cm_1',
    status: 'FAILED' as const,
    statusVersion: 3,
    currentStep: null,
    finalMessageId: 'msg_failed',
    latestEventSequence: 9,
    canCancel: false,
    canRetry,
    retryOfRunId: null,
    retryMode: null,
    retryDepth: 0,
    researchDepth: 'STANDARD' as const,
    answerDetail: 'STANDARD' as const,
    errorCode: canRetry ? 6007 : 6019,
    errorMessage: canRetry ? '模型调用超时' : 'Tool 调用额度已用尽',
    queuedAt: '2026-08-10T23:00:00.000Z',
    startedAt: '2026-08-10T23:00:01.000Z',
    endedAt: '2026-08-10T23:02:01.000Z',
  };
}

function assistantMessage(status: 'COMPLETED' | 'FAILED') {
  return {
    messageId: 'msg_failed',
    role: 'ASSISTANT' as const,
    status,
    contentText: status === 'FAILED' ? null : '研究结论',
    contentBlocks: [],
    version: 1,
    parentMessageId: 'msg_user_1',
    modelName: 'gpt-5.6-sol',
    run: {
      runId: 'run_failed',
      status,
      statusVersion: 3,
      endedAt: '2026-08-10T23:02:01.000Z',
      errorCode: status === 'FAILED' ? 6007 : null,
      errorMessage: status === 'FAILED' ? '模型调用超时' : null,
    },
    citations: [],
    createdAt: '2026-08-10T23:00:00.000Z',
    completedAt: '2026-08-10T23:02:01.000Z',
  };
}

function assistantTriggerMessage() {
  return {
    messageId: 'msg_user_1',
    role: 'USER' as const,
    status: 'COMPLETED' as const,
    contentText: '研究问题',
    contentBlocks: [],
    version: 1,
    parentMessageId: null,
    contextParentMessageId: null,
    modelName: null,
    run: null,
    citations: [],
    createdAt: '2026-08-10T22:59:59.000Z',
    completedAt: '2026-08-10T22:59:59.000Z',
  };
}

function branchAssistantMessage(
  messageId: string,
  runId: string,
  parentMessageId: string,
  version: number
) {
  return {
    messageId,
    role: 'ASSISTANT' as const,
    status: 'COMPLETED' as const,
    contentText: `回答 ${version}`,
    contentBlocks: [],
    version,
    parentMessageId,
    contextParentMessageId: parentMessageId,
    modelName: 'gpt-5.6-sol',
    run: {
      runId,
      status: 'COMPLETED' as const,
      statusVersion: 4,
      endedAt: '2026-08-20T01:00:05.000Z',
    },
    citations: [],
    createdAt: `2026-08-20T01:00:0${version}.000Z`,
    completedAt: '2026-08-20T01:00:05.000Z',
  };
}

function branchUserMessage() {
  return {
    messageId: 'msg_user_branch_1',
    role: 'USER' as const,
    status: 'COMPLETED' as const,
    contentText: '原问题',
    contentBlocks: [],
    version: 1,
    parentMessageId: null,
    contextParentMessageId: null,
    modelName: null,
    run: null,
    citations: [],
    createdAt: '2026-08-20T01:00:00.000Z',
    completedAt: '2026-08-20T01:00:00.000Z',
  };
}

function regeneratedCompletedSnapshot() {
  return {
    ...completedSnapshot(),
    runId: 'run_regenerated',
    finalMessageId: 'msg_assistant_v2',
  };
}

function regeneratedCompletedEvent(): AgentSseEvent {
  return {
    ...completedEvent(1),
    runId: 'run_regenerated',
    messageId: 'msg_assistant_v2',
    payload: { ...completedEvent(1).payload, finalMessageId: 'msg_assistant_v2' },
  } as AgentSseEvent;
}

function branchConversation(activeLeafMessageId: string, branchVersion: number) {
  return {
    ...conversation(),
    activeLeafMessageId,
    branchVersion,
    messageCount: 3,
  };
}

function branchListSnapshot(
  items: Array<ReturnType<typeof branchAssistantMessage> | ReturnType<typeof branchUserMessage>>,
  activeLeafMessageId: string,
  branchVersion: number,
  displayLeafMessageId = activeLeafMessageId
) {
  const isActiveBranch = activeLeafMessageId === displayLeafMessageId;
  return {
    projection: 'ACTIVE_BRANCH' as const,
    activeLeafMessageId,
    branchVersion,
    displayLeafMessageId,
    lineageComplete: true,
    isActiveBranch,
    displayBranchCompatible: isActiveBranch,
    canAdoptDisplay: !isActiveBranch,
    items,
    siblingGroups: [],
    nextBeforeMessageId: null,
  };
}

function loadBranchMessages(
  dispatch: ReturnType<typeof useAgentDispatch>,
  items = [
    branchUserMessage(),
    branchAssistantMessage('msg_assistant_v1', 'run_v1', 'msg_user_branch_1', 1),
  ]
) {
  dispatch({ type: 'MESSAGES_REQUESTED', conversationId: 'cm_1', generation: 1 });
  dispatch({
    type: 'MESSAGES_SUCCEEDED',
    conversationId: 'cm_1',
    generation: 1,
    items,
    nextBeforeMessageId: null,
    mode: 'replace',
    authoritative: true,
  });
}

function loadAssistantMessage(
  dispatch: ReturnType<typeof useAgentDispatch>,
  status: 'COMPLETED' | 'FAILED'
) {
  dispatch({ type: 'MESSAGES_REQUESTED', conversationId: 'cm_1', generation: 1 });
  dispatch({
    type: 'MESSAGES_SUCCEEDED',
    conversationId: 'cm_1',
    generation: 1,
    items: [assistantTriggerMessage(), assistantMessage(status)],
    nextBeforeMessageId: null,
    mode: 'replace',
    authoritative: true,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  setupRunResponse();
  mocks.getRunStatus.mockResolvedValue(runningSnapshot());
  mocks.getConversation.mockResolvedValue(conversation());
  mocks.adoptConversationBranch.mockResolvedValue({
    conversationId: 'cm_1',
    activeLeafMessageId: 'msg_regenerated',
    branchVersion: 2,
  });
  mocks.listMessages.mockResolvedValue({ items: [], nextBeforeMessageId: null });
  mocks.cancelRun.mockResolvedValue({
    runId: 'run_1',
    status: 'CANCEL_REQUESTED',
    statusVersion: 2,
    cancellationAccepted: true,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useAgentRun', () => {
  it('当前页事件流静默且状态查询曾超时，恢复后取回最终消息，不重发问题', async () => {
    vi.useFakeTimers();
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('核对一季报公告日期');
    });
    mocks.getRunStatus
      .mockRejectedValueOnce(new Error('请求超时'))
      .mockResolvedValue(completedSnapshot());
    mocks.listMessages.mockResolvedValue({
      items: [finalAssistantMessage()],
      nextBeforeMessageId: null,
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(14_999);
    });
    expect(mocks.getRunStatus).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(mocks.getRunStatus).toHaveBeenCalledTimes(1);
    expect(mocks.listMessages).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(hook.result.current.state.messages.byId.msg_assistant_1).toMatchObject({
      status: 'COMPLETED',
      contentText: '权威最终研究结论',
    });
    expect(mocks.sendMessage).toHaveBeenCalledTimes(1);
    expect(mocks.streamAgentRun).toHaveBeenCalledTimes(1);
    expect(mocks.cancelRun).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(mocks.getRunStatus).toHaveBeenCalledTimes(2);
    hook.unmount();
  });

  it('离开会话后忽略迟到的静默回查，不能覆盖其他会话或取消后台任务', async () => {
    vi.useFakeTimers();
    const hook = renderHook(() => ({ runner: useAgentRun('cm_1'), dispatch: useAgentDispatch() }), {
      wrapper,
    });
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('查询历史行情');
    });
    let finish!: (value: ReturnType<typeof completedSnapshot>) => void;
    mocks.getRunStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(mocks.getRunStatus).toHaveBeenCalledTimes(1);
    hook.unmount();
    finish(completedSnapshot());
    await vi.advanceTimersByTimeAsync(30_000);
    expect(mocks.listMessages).not.toHaveBeenCalled();
    expect(mocks.cancelRun).not.toHaveBeenCalled();
    expect(mocks.getRunStatus).toHaveBeenCalledTimes(1);
  });

  it('发送确认后建立 Run；页面卸载只中止 reader，不调用取消 API', async () => {
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });

    await act(async () => {
      await hook.result.current.runner.send('分析贵州茅台');
    });

    expect(mocks.sendMessage).toHaveBeenCalledTimes(1);
    expect(mocks.streamAgentRun).toHaveBeenCalledTimes(1);
    expect(hook.result.current.state.messages.orderedIdsByConversation.cm_1).toEqual([
      'msg_user_1',
      'msg_assistant_1',
    ]);

    const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
    expect(streamOptions.includeReasoning).toBe(true);
    hook.unmount();

    await waitFor(() => expect(streamOptions.signal?.aborted).toBe(true));
    expect(mocks.cancelRun).not.toHaveBeenCalled();
  });

  it('终态快照暂不可见或请求失败时有限重试，最终以权威消息补齐正文、模型与引用', async () => {
    vi.useFakeTimers();
    mocks.getRunStatus.mockResolvedValue(completedSnapshot());
    mocks.listMessages
      .mockResolvedValueOnce({ items: [], nextBeforeMessageId: null })
      .mockRejectedValueOnce(new Error('HTTP 503'))
      .mockResolvedValueOnce({ items: [finalAssistantMessage()], nextBeforeMessageId: null });
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('验证最终快照重试');
    });

    const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
    const terminal = completedEvent(1);
    await act(async () => {
      streamOptions.callbacks.onEvent(terminal, {
        runId: 'run_1',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
      streamOptions.callbacks.onTerminal?.(terminal, {
        runId: 'run_1',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
      await vi.runAllTimersAsync();
    });

    expect(mocks.listMessages).toHaveBeenCalledTimes(3);
    expect(hook.result.current.state.messages.byId.msg_assistant_1).toMatchObject({
      status: 'COMPLETED',
      contentText: '权威最终研究结论',
      modelName: 'gpt-5.6-sol',
      citations: [expect.objectContaining({ citationId: 'citation_1' })],
    });
    expect(hook.result.current.state.runs.byId.run_1).toMatchObject({
      status: 'COMPLETED',
      needsFinalSnapshot: false,
      finalSnapshotError: null,
    });
    hook.unmount();
  });

  it('终态快照重试耗尽时保留不完整标记与可见错误，不把失败静默吞掉', async () => {
    vi.useFakeTimers();
    mocks.getRunStatus.mockResolvedValue(completedSnapshot());
    mocks.listMessages.mockRejectedValue(new Error('HTTP 503'));
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('验证最终快照失败');
    });

    const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
    const terminal = completedEvent(1);
    await act(async () => {
      streamOptions.callbacks.onEvent(terminal, {
        runId: 'run_1',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
      streamOptions.callbacks.onTerminal?.(terminal, {
        runId: 'run_1',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
      await vi.runAllTimersAsync();
    });

    expect(mocks.listMessages).toHaveBeenCalledTimes(3);
    expect(hook.result.current.state.runs.byId.run_1).toMatchObject({
      status: 'COMPLETED',
      needsFinalSnapshot: true,
      finalSnapshotError: '最终快照同步失败：HTTP 503。当前回答与引用可能不完整。',
    });
    expect(hook.result.current.state.loadsByConversation.cm_1).toMatchObject({
      messagesStatus: 'error',
      messagesError: 'HTTP 503',
    });
    hook.unmount();
  });

  it('流异常断开后 REST 已收敛终态时，仍通过权威快照补齐最终消息', async () => {
    vi.useFakeTimers();
    let rejectStream: ((error: Error) => void) | undefined;
    mocks.streamAgentRun.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectStream = reject;
        })
    );
    mocks.getRunStatus.mockResolvedValue(completedSnapshot());
    mocks.listMessages
      .mockResolvedValueOnce({ items: [], nextBeforeMessageId: null })
      .mockResolvedValueOnce({ items: [finalAssistantMessage()], nextBeforeMessageId: null });
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('验证断线后终态收敛');
    });

    await act(async () => {
      rejectStream?.(new Error('流连接已断开'));
      await vi.runAllTimersAsync();
    });

    expect(mocks.getRunStatus).toHaveBeenCalledWith({ runId: 'run_1' });
    expect(mocks.listMessages).toHaveBeenCalledTimes(2);
    expect(hook.result.current.state.messages.byId.msg_assistant_1).toMatchObject({
      status: 'COMPLETED',
      contentText: '权威最终研究结论',
      modelName: 'gpt-5.6-sol',
      citations: [expect.objectContaining({ citationId: 'citation_1' })],
    });
    expect(hook.result.current.state.runs.byId.run_1).toMatchObject({
      status: 'COMPLETED',
      needsFinalSnapshot: false,
      finalSnapshotError: null,
    });
    hook.unmount();
  });

  it('组件卸载时取消终态快照重试，不继续请求或回写旧会话', async () => {
    vi.useFakeTimers();
    mocks.getRunStatus.mockResolvedValue(completedSnapshot());
    mocks.listMessages.mockResolvedValue({ items: [], nextBeforeMessageId: null });
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('验证卸载取消重试');
    });

    const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
    const terminal = completedEvent(1);
    await act(async () => {
      streamOptions.callbacks.onEvent(terminal, {
        runId: 'run_1',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
      streamOptions.callbacks.onTerminal?.(terminal, {
        runId: 'run_1',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mocks.listMessages).toHaveBeenCalledTimes(1);

    hook.unmount();
    await vi.runAllTimersAsync();

    expect(mocks.listMessages).toHaveBeenCalledTimes(1);
  });

  it('显式停止先查询权威状态，再携带最新 statusVersion 调用 cancelRun', async () => {
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('比较估值');
    });
    await act(async () => {
      await hook.result.current.runner.cancel();
    });

    expect(mocks.getRunStatus).toHaveBeenCalledWith({ runId: 'run_1' });
    expect(mocks.cancelRun).toHaveBeenCalledWith({ runId: 'run_1', expectedStatusVersion: 2 });
    hook.unmount();
  });

  it('状态预查和提交期间保持停止中，抑制重复点击和过期运行状态', async () => {
    let finish!: () => void;
    mocks.cancelRun.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () =>
          resolve({
            runId: 'run_1',
            status: 'CANCEL_REQUESTED',
            statusVersion: 3,
            cancellationAccepted: true,
          });
      })
    );
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('测试停止');
    });
    let pending!: Promise<void>;
    await act(async () => {
      pending = hook.result.current.runner.cancel();
    });
    expect(hook.result.current.runner.activeRun).toMatchObject({
      cancelRequested: true,
      stageLabel: '正在停止',
    });
    await act(async () => {
      await hook.result.current.runner.cancel();
    });
    expect(mocks.cancelRun).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
      await pending;
      hook.result.current.dispatch({
        type: 'RUN_STATUS_RECEIVED',
        snapshot: { ...runningSnapshot(3), status: 'CANCEL_REQUESTED', canCancel: false },
      });
    });
    expect(hook.result.current.runner.activeRun).toMatchObject({
      cancelRequested: true,
      stageLabel: '正在停止',
    });
    hook.unmount();
  });

  it('停止请求和回查均失败时可以再次停止', async () => {
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('测试停止');
    });
    mocks.getRunStatus
      .mockRejectedValueOnce(new Error('网络中断'))
      .mockRejectedValueOnce(new Error('网络中断'));
    await act(async () => {
      await hook.result.current.runner.cancel();
    });
    expect(hook.result.current.runner.activeRun).toMatchObject({ cancelRequested: false });
    await act(async () => {
      await hook.result.current.runner.cancel();
    });
    expect(mocks.cancelRun).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it.each(['status', 'messages'])('旧会话的 %s 延迟返回时不替换新会话的流', async (delayed) => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const delayedMock = delayed === 'status' ? mocks.getRunStatus : mocks.listMessages;
    mocks.getRunStatus.mockImplementation(async ({ runId }) => {
      if (runId === 'run_1' && delayed === 'status') await pending;
      return { ...runningSnapshot(), runId, conversationId: runId === 'run_1' ? 'cm_1' : 'cm_2' };
    });
    mocks.listMessages.mockImplementation(async ({ conversationId }) => {
      if (conversationId === 'cm_1' && delayed === 'messages') await pending;
      return { items: [], nextBeforeMessageId: null };
    });
    const hook = renderHook(
      () => ({
        runner: useAgentRun(useAgentState().currentConversationId),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    const discover = (id: number) =>
      hook.result.current.dispatch({
        type: 'RUN_DISCOVERED',
        runId: 'run_' + id,
        conversationId: 'cm_' + id,
        assistantMessageId: 'msg_assistant_' + id,
        status: 'RUNNING',
        statusVersion: 1,
      });
    act(() => discover(1));
    await waitFor(() => expect(delayedMock).toHaveBeenCalledTimes(1));
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_SELECTED', conversationId: 'cm_2' });
      discover(2);
    });
    await waitFor(() => expect(mocks.streamAgentRun).toHaveBeenCalledTimes(1));
    expect(delayedMock.mock.calls[0][1].aborted).toBe(true);
    await act(async () => release());
    expect(mocks.streamAgentRun).toHaveBeenCalledTimes(1);
    expect(mocks.streamAgentRun.mock.calls[0][0]).toMatchObject({
      runId: 'run_2',
      signal: { aborted: false },
    });
    hook.unmount();
  });

  it('旧会话的发送回执晚到时保留新会话当前流', async () => {
    let release!: () => void;
    mocks.sendMessage.mockReturnValueOnce(
      new Promise((resolve) => {
        release = () =>
          resolve({
            conversationId: 'cm_1',
            userMessageId: 'msg_user_1',
            assistantMessageId: 'msg_assistant_1',
            runId: 'run_1',
            runStatus: 'QUEUED',
            branchVersion: 0,
            streamEndpoint: '/api/agent/runs/events',
          });
      })
    );
    mocks.getRunStatus.mockResolvedValue({
      ...runningSnapshot(),
      runId: 'run_2',
      conversationId: 'cm_2',
    });
    const hook = renderHook(
      () => ({
        runner: useAgentRun(useAgentState().currentConversationId),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    let pending!: Promise<boolean>;
    await act(async () => {
      pending = hook.result.current.runner.send('第一问');
    });
    await waitFor(() => expect(mocks.sendMessage).toHaveBeenCalledOnce());
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_SELECTED', conversationId: 'cm_2' });
      hook.result.current.dispatch({
        type: 'RUN_DISCOVERED',
        runId: 'run_2',
        conversationId: 'cm_2',
        assistantMessageId: 'msg_assistant_2',
        status: 'RUNNING',
        statusVersion: 1,
      });
    });
    await waitFor(() => expect(mocks.streamAgentRun).toHaveBeenCalledTimes(1));
    await act(async () => {
      release();
      await pending;
    });
    expect(mocks.streamAgentRun).toHaveBeenCalledTimes(1);
    expect(mocks.streamAgentRun.mock.calls[0][0]).toMatchObject({
      runId: 'run_2',
      signal: { aborted: false },
    });
    hook.unmount();
  });

  it('恢复任务回查超时时暂停，手动继续后可重新连接', async () => {
    mocks.getRunStatus
      .mockRejectedValueOnce(new Error('回查超时'))
      .mockResolvedValueOnce(runningSnapshot(7));
    const { result } = renderHook(
      () => ({ runner: useAgentRun('cm_1'), dispatch: useAgentDispatch() }),
      { wrapper }
    );
    act(() =>
      result.current.dispatch({
        type: 'RUN_DISCOVERED',
        conversationId: 'cm_1',
        runId: 'run_1',
        assistantMessageId: 'msg_assistant_1',
        status: 'RUNNING',
        statusVersion: 1,
      })
    );
    await waitFor(() => expect(result.current.runner.activeRun?.connectionState).toBe('PAUSED'));
    expect(result.current.runner.commandError).toBe('回查超时');
    expect(mocks.streamAgentRun).not.toHaveBeenCalled();
    act(() => result.current.runner.continueReceiving());
    await waitFor(() => expect(mocks.streamAgentRun).toHaveBeenCalledTimes(1));
    expect(result.current.runner.commandError).toBeNull();
  });

  it('页面刷新发现运行中任务时，从客户端尚未应用事件的起点重放', async () => {
    mocks.getRunStatus.mockResolvedValue(runningSnapshot(7));
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );

    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
      hook.result.current.dispatch({
        type: 'RUN_DISCOVERED',
        runId: 'run_1',
        conversationId: 'cm_1',
        assistantMessageId: 'msg_assistant_1',
        status: 'RUNNING',
        statusVersion: 1,
      });
    });

    await waitFor(() => expect(mocks.streamAgentRun).toHaveBeenCalledTimes(1));
    expect(mocks.streamAgentRun.mock.calls[0][0]).toMatchObject({
      runId: 'run_1',
      afterSequence: 0,
    });
    expect(hook.result.current.state.runs.byId.run_1).toMatchObject({
      latestEventSequence: 0,
      latestPersistedEventSequence: 7,
    });
    await act(async () => {
      expect(await hook.result.current.runner.send('运行中的下一条')).toBe(false);
    });
    expect(mocks.sendMessage).not.toHaveBeenCalled();
    hook.unmount();
  });

  it('断线刷新服务端水位后，继续接收仍从最后已应用事件续接', async () => {
    mocks.getRunStatus.mockResolvedValue(runningSnapshot(5));
    let firstStreamOptions: StreamAgentRunOptions | undefined;
    let rejectFirstStream: ((error: Error) => void) | undefined;
    mocks.streamAgentRun.mockImplementationOnce(
      (options: StreamAgentRunOptions) =>
        new Promise((_resolve, reject) => {
          firstStreamOptions = options;
          rejectFirstStream = reject;
        })
    );

    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('分析断线恢复');
    });

    const event = reasoningEvent(1);
    act(() => {
      firstStreamOptions?.callbacks.onEvent(event, {
        runId: 'run_1',
        lastAppliedSequence: 1,
        lastEventId: event.eventId,
        connectionGeneration: 1,
      });
    });
    expect(hook.result.current.state.runs.byId.run_1.latestEventSequence).toBe(1);

    await act(async () => {
      rejectFirstStream?.(new Error('流连接已断开'));
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    });
    await waitFor(() => {
      expect(hook.result.current.state.runs.byId.run_1).toMatchObject({
        connectionState: 'PAUSED',
        latestEventSequence: 1,
        latestPersistedEventSequence: 5,
      });
    });

    act(() => {
      hook.result.current.runner.continueReceiving();
    });
    await waitFor(() => expect(mocks.streamAgentRun).toHaveBeenCalledTimes(2));
    expect(mocks.streamAgentRun.mock.calls[1][0]).toMatchObject({
      runId: 'run_1',
      afterSequence: 1,
      lastEventId: 'evt_reasoning_1',
    });
    hook.unmount();
  });

  it('取消遇到 statusVersion 冲突时刷新权威状态并只重试一次', async () => {
    mocks.getRunStatus
      .mockResolvedValueOnce(runningSnapshot(2))
      .mockResolvedValueOnce(runningSnapshot(3));
    mocks.cancelRun
      .mockRejectedValueOnce(new Error('Agent Run statusVersion 冲突'))
      .mockResolvedValueOnce({
        runId: 'run_1',
        status: 'CANCEL_REQUESTED',
        statusVersion: 4,
        cancellationAccepted: true,
      });
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
    });
    await act(async () => {
      await hook.result.current.runner.send('比较估值');
    });
    await act(async () => {
      await hook.result.current.runner.cancel();
    });

    expect(mocks.cancelRun.mock.calls).toEqual([
      [{ runId: 'run_1', expectedStatusVersion: 2 }],
      [{ runId: 'run_1', expectedStatusVersion: 3 }],
    ]);
    hook.unmount();
  });

  it('深链会话尚未加载时保留输入且不发送', async () => {
    const hook = renderHook(() => useAgentRun('cm_1'), { wrapper });
    let accepted = true;
    await act(async () => {
      accepted = await hook.result.current.send('立即发送');
    });

    expect(accepted).toBe(false);
    expect(hook.result.current.commandError).toBe('会话尚未加载完成');
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });

  it('失败 Run 可安全重试时续跑检查点，不重新执行完整研究', async () => {
    mocks.getRunStatus.mockResolvedValue(failedSnapshot(true));
    mocks.retryRun.mockResolvedValue({
      conversationId: 'cm_1',
      sourceRunId: 'run_failed',
      assistantMessageId: 'msg_retry',
      runId: 'run_retry',
      runStatus: 'QUEUED',
      retryMode: 'SAFE_CHECKPOINT',
      branchVersion: 0,
      streamEndpoint: '/api/agent/runs/events',
    });
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
      loadAssistantMessage(hook.result.current.dispatch, 'FAILED');
    });

    let accepted = false;
    await act(async () => {
      const resume = hook.result.current.runner.regenerate('msg_failed', 'CONTINUE');
      expect(await hook.result.current.runner.regenerate('msg_failed', 'REGENERATE')).toBe(false);
      accepted = await resume;
    });

    expect(accepted).toBe(true);
    expect(mocks.getRunStatus).toHaveBeenCalledWith({ runId: 'run_failed' });
    expect(mocks.retryRun).toHaveBeenCalledWith({
      clientRequestId: expect.any(String),
      runId: 'run_failed',
    });
    expect(mocks.regenerateMessage).not.toHaveBeenCalled();
    expect(mocks.streamAgentRun).toHaveBeenCalledWith(
      expect.objectContaining({ runId: 'run_retry' })
    );
    hook.unmount();
  });

  it('安全 retry 在服务端原子发现 6051 时不启动 Run，并刷新另一 Tab 的权威分支', async () => {
    const otherBranchItems = [
      branchUserMessage(),
      branchAssistantMessage('msg_other_client', 'run_other_client', 'msg_user_branch_1', 2),
    ];
    mocks.getRunStatus.mockResolvedValue(failedSnapshot(true));
    mocks.retryRun.mockRejectedValue(
      new AgentClientError('源失败运行已脱离当前会话分支', {
        kind: 'BUSINESS',
        code: 6051,
        status: 409,
      })
    );
    mocks.getConversation.mockResolvedValue(branchConversation('msg_other_client', 2));
    mocks.listMessages.mockResolvedValue(
      branchListSnapshot(otherBranchItems, 'msg_other_client', 2)
    );
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
      loadAssistantMessage(hook.result.current.dispatch, 'FAILED');
    });

    let accepted = true;
    await act(async () => {
      accepted = await hook.result.current.runner.regenerate('msg_failed', 'CONTINUE');
    });

    expect(accepted).toBe(false);
    expect(mocks.retryRun).toHaveBeenCalledTimes(1);
    expect(mocks.streamAgentRun).not.toHaveBeenCalled();
    expect(hook.result.current.state.runs.byId.run_retry).toBeUndefined();
    expect(hook.result.current.state.conversations.byId.cm_1).toMatchObject({
      activeLeafMessageId: 'msg_other_client',
      branchVersion: 2,
    });
    expect(hook.result.current.state.loadsByConversation.cm_1.messageProjection).toMatchObject({
      activeLeafMessageId: 'msg_other_client',
      displayLeafMessageId: 'msg_other_client',
      branchVersion: 2,
      isActiveBranch: true,
    });
    expect(hook.result.current.runner.commandError).toContain('其他页面变更');
    hook.unmount();
  });

  it.each([true, false])('用户选重新回答时直接按当前模型生成，canRetry 为 %s', async (canRetry) => {
    mocks.getRunStatus.mockResolvedValue(failedSnapshot(canRetry));
    mocks.regenerateMessage.mockResolvedValue({
      conversationId: 'cm_1',
      sourceMessageId: 'msg_failed',
      assistantMessageId: 'msg_regenerated',
      runId: 'run_regenerated',
      runStatus: 'QUEUED',
      branchVersion: 0,
      streamEndpoint: '/api/agent/runs/events',
    });
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
      loadAssistantMessage(hook.result.current.dispatch, 'FAILED');
    });

    await act(async () => {
      await hook.result.current.runner.regenerate('msg_failed', 'REGENERATE');
    });

    expect(mocks.getRunStatus).not.toHaveBeenCalled();
    expect(mocks.regenerateMessage).toHaveBeenCalledWith({
      clientRequestId: expect.any(String),
      messageId: 'msg_failed',
      modelPolicy: 'MANUAL',
    });
    expect(mocks.retryRun).not.toHaveBeenCalled();
    hook.unmount();
  });

  it('继续时检查点失效，显示原因并等待用户选择是否从头回答', async () => {
    mocks.getRunStatus.mockResolvedValue(failedSnapshot(false));
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        dispatch: useAgentDispatch(),
        state: useAgentState(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
      loadAssistantMessage(hook.result.current.dispatch, 'FAILED');
    });
    await act(async () => {
      expect(await hook.result.current.runner.regenerate('msg_failed', 'CONTINUE')).toBe(false);
    });
    expect(mocks.retryRun).not.toHaveBeenCalled();
    expect(mocks.regenerateMessage).not.toHaveBeenCalled();
    expect(hook.result.current.runner.commandError).toContain('暂无可用检查点');
    expect(hook.result.current.state.runs.byId.run_failed.canRetry).toBe(false);
    hook.unmount();
  });

  it('已完成回答仍执行完整重新生成，不查询失败 Run 状态', async () => {
    mocks.regenerateMessage.mockResolvedValue({
      conversationId: 'cm_1',
      sourceMessageId: 'msg_failed',
      assistantMessageId: 'msg_regenerated',
      runId: 'run_regenerated',
      runStatus: 'QUEUED',
      branchVersion: 0,
      streamEndpoint: '/api/agent/runs/events',
    });
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({ type: 'CONVERSATION_CREATED', conversation: conversation() });
      loadAssistantMessage(hook.result.current.dispatch, 'COMPLETED');
    });

    await act(async () => {
      await hook.result.current.runner.regenerate('msg_failed');
    });

    expect(mocks.regenerateMessage).toHaveBeenCalledWith({
      clientRequestId: expect.any(String),
      messageId: 'msg_failed',
      modelPolicy: 'MANUAL',
    });
    expect(mocks.getRunStatus).not.toHaveBeenCalled();
    expect(mocks.retryRun).not.toHaveBeenCalled();
    hook.unmount();
  });

  it('REG-branch-1：重新生成完成后采纳可见 v2，下一问显式携带 v2 与最新 CAS', async () => {
    const completedMessages = [
      branchUserMessage(),
      branchAssistantMessage('msg_assistant_v2', 'run_regenerated', 'msg_user_branch_1', 2),
    ];
    mocks.regenerateMessage.mockResolvedValue({
      conversationId: 'cm_1',
      sourceMessageId: 'msg_assistant_v1',
      assistantMessageId: 'msg_assistant_v2',
      runId: 'run_regenerated',
      runStatus: 'QUEUED',
      branchVersion: 1,
      streamEndpoint: '/api/agent/runs/events',
    });
    mocks.getRunStatus.mockResolvedValue(regeneratedCompletedSnapshot());
    mocks.listMessages.mockResolvedValue(
      branchListSnapshot(completedMessages, 'msg_assistant_v2', 2)
    );
    mocks.getConversation.mockResolvedValue(branchConversation('msg_assistant_v2', 2));
    mocks.adoptConversationBranch.mockResolvedValue({
      conversationId: 'cm_1',
      activeLeafMessageId: 'msg_assistant_v2',
      branchVersion: 2,
    });

    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({
        type: 'CONVERSATION_CREATED',
        conversation: branchConversation('msg_assistant_v1', 1),
      });
      loadBranchMessages(hook.result.current.dispatch);
    });
    await act(async () => {
      await hook.result.current.runner.regenerate('msg_assistant_v1');
    });
    expect(hook.result.current.state.messages.orderedIdsByConversation.cm_1).toEqual([
      'msg_user_branch_1',
      'msg_assistant_v2',
    ]);
    expect(hook.result.current.state.loadsByConversation.cm_1.messageProjection).toMatchObject({
      activeLeafMessageId: 'msg_assistant_v1',
      displayLeafMessageId: 'msg_assistant_v2',
      isActiveBranch: false,
      displayBranchCompatible: true,
    });

    const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
    const terminal = regeneratedCompletedEvent();
    act(() => {
      streamOptions.callbacks.onTerminal?.(terminal, {
        runId: 'run_regenerated',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
    });

    await waitFor(() =>
      expect(hook.result.current.state.runs.byId.run_regenerated.branchAdoption?.status).toBe(
        'ADOPTED'
      )
    );
    expect(mocks.adoptConversationBranch).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(hook.result.current.state.conversations.byId.cm_1).toMatchObject({
        activeLeafMessageId: 'msg_assistant_v2',
        branchVersion: 2,
      })
    );

    mocks.sendMessage.mockResolvedValue({
      conversationId: 'cm_1',
      userMessageId: 'msg_user_follow_up',
      assistantMessageId: 'msg_assistant_follow_up',
      runId: 'run_follow_up',
      runStatus: 'QUEUED',
      branchVersion: 2,
      streamEndpoint: '/api/agent/runs/events',
    });
    await act(async () => {
      await hook.result.current.runner.send('基于新答案继续追问');
    });

    expect(mocks.sendMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        conversationId: 'cm_1',
        baseAssistantMessageId: 'msg_assistant_v2',
        expectedBranchVersion: 2,
      })
    );
    hook.unmount();
  });

  it('REG-branch-2：采纳响应丢失时以刷新后的 active leaf 判定成功', async () => {
    mocks.regenerateMessage.mockResolvedValue({
      conversationId: 'cm_1',
      sourceMessageId: 'msg_assistant_v1',
      assistantMessageId: 'msg_assistant_v2',
      runId: 'run_regenerated',
      runStatus: 'QUEUED',
      branchVersion: 1,
      streamEndpoint: '/api/agent/runs/events',
    });
    mocks.getRunStatus.mockResolvedValue(regeneratedCompletedSnapshot());
    mocks.listMessages.mockResolvedValue(
      branchListSnapshot(
        [
          branchUserMessage(),
          branchAssistantMessage('msg_assistant_v2', 'run_regenerated', 'msg_user_branch_1', 2),
        ],
        'msg_assistant_v1',
        1,
        'msg_assistant_v2'
      )
    );
    mocks.getConversation
      .mockResolvedValueOnce(branchConversation('msg_assistant_v1', 1))
      .mockResolvedValueOnce(branchConversation('msg_assistant_v2', 2));
    mocks.adoptConversationBranch.mockRejectedValue(
      new AgentClientError('响应在提交后断开', { kind: 'NETWORK' })
    );

    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({
        type: 'CONVERSATION_CREATED',
        conversation: branchConversation('msg_assistant_v1', 1),
      });
      loadBranchMessages(hook.result.current.dispatch);
    });
    await act(async () => {
      await hook.result.current.runner.regenerate('msg_assistant_v1');
    });
    const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
    const terminal = regeneratedCompletedEvent();
    act(() => {
      streamOptions.callbacks.onTerminal?.(terminal, {
        runId: 'run_regenerated',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
    });

    await waitFor(() =>
      expect(hook.result.current.state.runs.byId.run_regenerated.branchAdoption?.status).toBe(
        'ADOPTED'
      )
    );
    expect(mocks.adoptConversationBranch).toHaveBeenCalledTimes(1);
    expect(mocks.listMessages).toHaveBeenCalledWith(
      expect.objectContaining({
        projection: 'ACTIVE_BRANCH',
        displayMessageId: 'msg_assistant_v2',
      }),
      expect.any(AbortSignal)
    );
    expect(hook.result.current.state.conversations.byId.cm_1).toMatchObject({
      activeLeafMessageId: 'msg_assistant_v2',
      branchVersion: 2,
    });
    expect(hook.result.current.runner.commandError).toBeNull();
    hook.unmount();
  });

  it('REG-branch-3：采纳 CAS 冲突后刷新，不覆盖另一客户端已选分支', async () => {
    mocks.regenerateMessage.mockResolvedValue({
      conversationId: 'cm_1',
      sourceMessageId: 'msg_assistant_v1',
      assistantMessageId: 'msg_assistant_v2',
      runId: 'run_regenerated',
      runStatus: 'QUEUED',
      branchVersion: 1,
      streamEndpoint: '/api/agent/runs/events',
    });
    mocks.getRunStatus.mockResolvedValue(regeneratedCompletedSnapshot());
    mocks.listMessages.mockResolvedValue(
      branchListSnapshot(
        [
          branchUserMessage(),
          branchAssistantMessage('msg_assistant_v2', 'run_regenerated', 'msg_user_branch_1', 2),
        ],
        'msg_other_client',
        2,
        'msg_assistant_v2'
      )
    );
    mocks.getConversation
      .mockResolvedValueOnce(branchConversation('msg_assistant_v1', 1))
      .mockResolvedValueOnce(branchConversation('msg_other_client', 2));
    mocks.adoptConversationBranch.mockRejectedValue(
      new AgentClientError('会话分支已变化', { kind: 'BUSINESS', code: 6051, status: 409 })
    );

    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({
        type: 'CONVERSATION_CREATED',
        conversation: branchConversation('msg_assistant_v1', 1),
      });
      loadBranchMessages(hook.result.current.dispatch);
    });
    await act(async () => {
      await hook.result.current.runner.regenerate('msg_assistant_v1');
    });
    const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
    const terminal = regeneratedCompletedEvent();
    act(() => {
      streamOptions.callbacks.onTerminal?.(terminal, {
        runId: 'run_regenerated',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
    });

    await waitFor(() =>
      expect(hook.result.current.state.runs.byId.run_regenerated.branchAdoption?.status).toBe(
        'CONFLICT'
      )
    );
    expect(mocks.adoptConversationBranch).toHaveBeenCalledTimes(1);
    expect(hook.result.current.state.conversations.byId.cm_1).toMatchObject({
      activeLeafMessageId: 'msg_other_client',
      branchVersion: 2,
    });
    expect(hook.result.current.runner.commandError).toContain('其他页面切换');
    hook.unmount();
  });

  it.each([
    ['FAILED', 'agent.failed'],
    ['CANCELLED', 'agent.cancelled'],
  ] as const)(
    'REG-branch-terminal：重新生成以 %s 结束后不再把目标消息作为下一问 base',
    async (status, eventType) => {
      mocks.regenerateMessage.mockResolvedValue({
        conversationId: 'cm_1',
        sourceMessageId: 'msg_assistant_v1',
        assistantMessageId: 'msg_assistant_v2',
        runId: 'run_regenerated',
        runStatus: 'QUEUED',
        branchVersion: 1,
        streamEndpoint: '/api/agent/runs/events',
      });
      mocks.getRunStatus.mockResolvedValue({
        ...regeneratedCompletedSnapshot(),
        status,
        canRetry: false,
        errorCode: status === 'FAILED' ? 6007 : null,
        errorMessage: status === 'FAILED' ? '模型调用失败' : null,
      });
      mocks.listMessages.mockResolvedValue({
        projection: 'ACTIVE_BRANCH',
        activeLeafMessageId: 'msg_assistant_v1',
        branchVersion: 1,
        displayLeafMessageId: 'msg_assistant_v2',
        lineageComplete: true,
        isActiveBranch: false,
        displayBranchCompatible: true,
        canAdoptDisplay: false,
        items: [
          branchUserMessage(),
          branchAssistantMessage('msg_assistant_v1', 'run_v1', 'msg_user_branch_1', 1),
          {
            ...branchAssistantMessage(
              'msg_assistant_v2',
              'run_regenerated',
              'msg_user_branch_1',
              2
            ),
            status,
            contentText: status === 'FAILED' ? null : '',
            run: {
              runId: 'run_regenerated',
              status,
              statusVersion: 4,
              endedAt: '2026-08-20T01:00:05.000Z',
              errorCode: status === 'FAILED' ? 6007 : null,
              errorMessage: status === 'FAILED' ? '模型调用失败' : null,
            },
          },
        ],
        siblingGroups: [],
        nextBeforeMessageId: null,
      });
      mocks.getConversation.mockResolvedValue(branchConversation('msg_assistant_v1', 1));
      mocks.sendMessage.mockResolvedValue({
        conversationId: 'cm_1',
        userMessageId: 'msg_user_follow_up',
        assistantMessageId: 'msg_assistant_follow_up',
        runId: 'run_follow_up',
        runStatus: 'QUEUED',
        branchVersion: 1,
        streamEndpoint: '/api/agent/runs/events',
      });

      const hook = renderHook(
        () => ({
          runner: useAgentRun('cm_1'),
          state: useAgentState(),
          dispatch: useAgentDispatch(),
        }),
        { wrapper }
      );
      act(() => {
        hook.result.current.dispatch({
          type: 'CONVERSATION_CREATED',
          conversation: branchConversation('msg_assistant_v1', 1),
        });
        loadBranchMessages(hook.result.current.dispatch);
      });
      await act(async () => {
        await hook.result.current.runner.regenerate('msg_assistant_v1');
      });
      const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
      const fixture = AGENT_EVENT_FIXTURES.find((event) => event.type === eventType);
      if (!fixture) throw new Error(`缺少 ${eventType} fixture`);
      const terminal = {
        ...fixture,
        runId: 'run_regenerated',
        conversationId: 'cm_1',
        messageId: 'msg_assistant_v2',
      } as AgentSseEvent;
      act(() => {
        streamOptions.callbacks.onTerminal?.(terminal, {
          runId: 'run_regenerated',
          lastAppliedSequence: 1,
          lastEventId: terminal.eventId,
          connectionGeneration: 1,
        });
      });

      await waitFor(() =>
        expect(hook.result.current.state.runs.byId.run_regenerated.status).toBe(status)
      );
      expect(hook.result.current.state.runs.byId.run_regenerated.branchAdoption?.status).not.toBe(
        'PENDING'
      );

      await act(async () => {
        await hook.result.current.runner.send('沿当前有效分支继续');
      });
      expect(mocks.sendMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          baseAssistantMessageId: 'msg_assistant_v1',
          expectedBranchVersion: 1,
        })
      );
      hook.unmount();
    }
  );

  it('REG-branch-4：安全 retry 由后端推进 active leaf，客户端不重复 adopt', async () => {
    mocks.getRunStatus.mockResolvedValueOnce(failedSnapshot(true)).mockResolvedValueOnce({
      ...completedSnapshot(),
      runId: 'run_retry',
      finalMessageId: 'msg_retry',
    });
    mocks.retryRun.mockResolvedValue({
      conversationId: 'cm_1',
      sourceRunId: 'run_failed',
      assistantMessageId: 'msg_retry',
      runId: 'run_retry',
      runStatus: 'QUEUED',
      retryMode: 'SAFE_CHECKPOINT',
      branchVersion: 1,
      streamEndpoint: '/api/agent/runs/events',
    });
    mocks.listMessages.mockResolvedValue({
      items: [branchAssistantMessage('msg_retry', 'run_retry', 'msg_user_1', 2)],
      nextBeforeMessageId: null,
    });
    mocks.getConversation.mockResolvedValue(branchConversation('msg_retry', 2));

    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({
        type: 'CONVERSATION_CREATED',
        conversation: branchConversation('msg_assistant_v1', 1),
      });
      loadAssistantMessage(hook.result.current.dispatch, 'FAILED');
    });
    await act(async () => {
      await hook.result.current.runner.regenerate('msg_failed', 'CONTINUE');
    });
    const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
    const terminal = {
      ...completedEvent(1),
      runId: 'run_retry',
      messageId: 'msg_retry',
      payload: { ...completedEvent(1).payload, finalMessageId: 'msg_retry' },
    } as AgentSseEvent;
    act(() => {
      streamOptions.callbacks.onTerminal?.(terminal, {
        runId: 'run_retry',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
    });

    await waitFor(() =>
      expect(hook.result.current.state.runs.byId.run_retry.status).toBe('COMPLETED')
    );
    mocks.sendMessage.mockResolvedValue({
      conversationId: 'cm_1',
      userMessageId: 'msg_user_after_retry',
      assistantMessageId: 'msg_assistant_after_retry',
      runId: 'run_after_retry',
      runStatus: 'QUEUED',
      branchVersion: 2,
      streamEndpoint: '/api/agent/runs/events',
    });
    await act(async () => {
      await hook.result.current.runner.send('基于 retry 结果继续');
    });

    expect(mocks.adoptConversationBranch).not.toHaveBeenCalled();
    expect(mocks.sendMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        baseAssistantMessageId: 'msg_retry',
        expectedBranchVersion: 2,
      })
    );
    hook.unmount();
  });

  it('查看历史版本时仍允许普通发送，并始终沿服务端 active leaf', async () => {
    mocks.getConversation.mockResolvedValue(branchConversation('msg_assistant_v1', 7));
    mocks.sendMessage.mockResolvedValue({
      conversationId: 'cm_1',
      userMessageId: 'msg_user_authoritative',
      assistantMessageId: 'msg_assistant_authoritative',
      runId: 'run_authoritative',
      runStatus: 'QUEUED',
      branchVersion: 7,
      streamEndpoint: '/api/agent/runs/events',
    });
    const hook = renderHook(() => ({ runner: useAgentRun('cm_1'), dispatch: useAgentDispatch() }), {
      wrapper,
    });
    act(() => {
      hook.result.current.dispatch({
        type: 'CONVERSATION_CREATED',
        conversation: branchConversation('msg_assistant_v1', 7),
      });
      const historicalItems = [
        branchUserMessage(),
        branchAssistantMessage('msg_assistant_v1', 'run_v1', 'msg_user_branch_1', 1),
        branchAssistantMessage('msg_abandoned_v2', 'run_v2', 'msg_user_branch_1', 2),
      ];
      hook.result.current.dispatch({
        type: 'MESSAGES_REQUESTED',
        conversationId: 'cm_1',
        generation: 1,
      });
      hook.result.current.dispatch({
        type: 'MESSAGES_SUCCEEDED',
        conversationId: 'cm_1',
        generation: 1,
        items: historicalItems,
        nextBeforeMessageId: null,
        projection: branchListSnapshot(historicalItems, 'msg_assistant_v1', 7, 'msg_abandoned_v2'),
        mode: 'replace',
        authoritative: true,
      });
    });

    await act(async () => {
      await hook.result.current.runner.send('沿当前主分支继续');
    });

    expect(mocks.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        baseAssistantMessageId: 'msg_assistant_v1',
        expectedBranchVersion: 7,
      })
    );
    hook.unmount();
  });

  it('send 收到 6050 时保留 exact request 与 CAS，不误判为 branch conflict', async () => {
    mocks.getConversation.mockResolvedValue(branchConversation('msg_assistant_v1', 3));
    mocks.sendMessage.mockRejectedValue(
      new AgentClientError('已有 active Run', { kind: 'BUSINESS', code: 6050, status: 409 })
    );
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({
        type: 'CONVERSATION_CREATED',
        conversation: branchConversation('msg_assistant_v1', 3),
      });
      loadBranchMessages(hook.result.current.dispatch);
    });

    await act(async () => {
      await hook.result.current.runner.send('等待已有任务后发送');
    });

    const request = mocks.sendMessage.mock.calls[0][0] as {
      clientRequestId: string;
      baseAssistantMessageId: string;
      expectedBranchVersion: number;
    };
    const local = Object.values(hook.result.current.state.messages.byId).find((message) =>
      message.localId?.startsWith('local:')
    );
    expect(local).toMatchObject({
      clientRequestId: request.clientRequestId,
      baseAssistantMessageId: 'msg_assistant_v1',
      expectedBranchVersion: 3,
      deliveryStatus: 'UNSENT',
    });
    expect(mocks.listMessages).not.toHaveBeenCalled();
    expect(hook.result.current.runner.commandError).toContain('已有任务运行中');
    hook.unmount();
  });

  it('adopt 收到 6050 时保留 regenerate intent，不永久标记为 CAS conflict', async () => {
    mocks.regenerateMessage.mockResolvedValue({
      conversationId: 'cm_1',
      sourceMessageId: 'msg_assistant_v1',
      assistantMessageId: 'msg_assistant_v2',
      runId: 'run_regenerated',
      runStatus: 'QUEUED',
      branchVersion: 1,
      streamEndpoint: '/api/agent/runs/events',
    });
    mocks.getRunStatus.mockResolvedValue(regeneratedCompletedSnapshot());
    mocks.listMessages.mockResolvedValue({
      items: [
        branchUserMessage(),
        branchAssistantMessage('msg_assistant_v1', 'run_v1', 'msg_user_branch_1', 1),
        branchAssistantMessage('msg_assistant_v2', 'run_regenerated', 'msg_user_branch_1', 2),
      ],
      nextBeforeMessageId: null,
    });
    mocks.getConversation.mockResolvedValue(branchConversation('msg_assistant_v1', 1));
    mocks.adoptConversationBranch.mockRejectedValue(
      new AgentClientError('已有 active Run', { kind: 'BUSINESS', code: 6050, status: 409 })
    );
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({
        type: 'CONVERSATION_CREATED',
        conversation: branchConversation('msg_assistant_v1', 1),
      });
      loadBranchMessages(hook.result.current.dispatch);
    });
    await act(async () => {
      await hook.result.current.runner.regenerate('msg_assistant_v1');
    });
    const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
    const terminal = regeneratedCompletedEvent();
    act(() => {
      streamOptions.callbacks.onTerminal?.(terminal, {
        runId: 'run_regenerated',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
    });

    await waitFor(() =>
      expect(hook.result.current.state.runs.byId.run_regenerated.branchAdoption).toMatchObject({
        targetMessageId: 'msg_assistant_v2',
        expectedBranchVersion: 1,
        status: 'UNCERTAIN',
      })
    );
    expect(mocks.adoptConversationBranch).toHaveBeenCalledTimes(1);
    expect(hook.result.current.runner.commandError).toContain('已有其他任务运行中');
    hook.unmount();
  });

  it('send 收到 6051 时先 rebase 本地消息再刷新投影，未发送内容仍保持可见', async () => {
    mocks.getConversation
      .mockResolvedValueOnce(branchConversation('msg_assistant_v1', 4))
      .mockResolvedValueOnce(branchConversation('msg_other_client', 5));
    mocks.listMessages.mockResolvedValue({
      projection: 'ACTIVE_BRANCH',
      activeLeafMessageId: 'msg_other_client',
      branchVersion: 5,
      displayLeafMessageId: 'msg_other_client',
      lineageComplete: true,
      isActiveBranch: true,
      displayBranchCompatible: true,
      canAdoptDisplay: false,
      items: [
        branchUserMessage(),
        branchAssistantMessage('msg_other_client', 'run_other_client', 'msg_user_branch_1', 2),
      ],
      siblingGroups: [],
      nextBeforeMessageId: null,
    });
    mocks.sendMessage.mockRejectedValueOnce(
      new AgentClientError('branch CAS conflict', {
        kind: 'BUSINESS',
        code: 6051,
        status: 409,
      })
    );

    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({
        type: 'CONVERSATION_CREATED',
        conversation: branchConversation('msg_assistant_v1', 4),
      });
      loadBranchMessages(hook.result.current.dispatch);
    });

    await act(async () => {
      await hook.result.current.runner.send('保留这条跨页冲突消息');
    });

    const localMessageId = hook.result.current.state.messages.orderedIdsByConversation.cm_1.find(
      (messageId) => messageId.startsWith('local:')
    );
    expect(localMessageId).toBeDefined();
    expect(hook.result.current.state.messages.byId[localMessageId!]).toMatchObject({
      contentText: '保留这条跨页冲突消息',
      deliveryStatus: 'UNSENT',
      baseAssistantMessageId: 'msg_other_client',
      expectedBranchVersion: 5,
    });
    expect(hook.result.current.runner.commandError).toContain('其他页面变更');
    hook.unmount();
  });

  it('retryUnsent 收到 6051 后按 authoritative leaf rebase/rekey，下一次重试成功', async () => {
    mocks.getConversation.mockResolvedValue(branchConversation('msg_other_client', 5));
    mocks.listMessages.mockResolvedValue({
      projection: 'ACTIVE_BRANCH',
      activeLeafMessageId: 'msg_other_client',
      branchVersion: 5,
      displayLeafMessageId: 'msg_other_client',
      lineageComplete: true,
      isActiveBranch: true,
      displayBranchCompatible: true,
      canAdoptDisplay: false,
      items: [],
      siblingGroups: [],
      nextBeforeMessageId: null,
    });
    mocks.sendMessage.mockRejectedValueOnce(
      new AgentClientError('branch CAS conflict', {
        kind: 'BUSINESS',
        code: 6051,
        status: 409,
      })
    );
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    const staleRequestId = '00000000-0000-4000-8000-000000000099';
    act(() => {
      hook.result.current.dispatch({
        type: 'CONVERSATION_CREATED',
        conversation: branchConversation('msg_assistant_v1', 4),
      });
      hook.result.current.dispatch({
        type: 'OPTIMISTIC_USER_MESSAGE_ADDED',
        conversationId: 'cm_1',
        message: {
          messageId: 'local:stale-cas',
          conversationId: 'cm_1',
          role: 'USER',
          status: 'FAILED',
          contentText: '重试这条消息',
          contentBlocks: [],
          version: 1,
          parentMessageId: null,
          contextParentMessageId: 'msg_assistant_v1',
          modelName: null,
          run: null,
          citations: [],
          createdAt: '2026-08-20T01:10:00.000Z',
          completedAt: null,
          clientRequestId: staleRequestId,
          localId: 'local:stale-cas',
          deliveryStatus: 'UNSENT',
          baseAssistantMessageId: 'msg_assistant_v1',
          expectedBranchVersion: 4,
        },
      });
    });

    await act(async () => {
      await hook.result.current.runner.retryUnsent(
        hook.result.current.state.messages.byId['local:stale-cas']
      );
    });
    const rebased = hook.result.current.state.messages.byId['local:stale-cas'];
    expect(rebased).toMatchObject({
      baseAssistantMessageId: 'msg_other_client',
      expectedBranchVersion: 5,
      deliveryStatus: 'UNSENT',
    });
    expect(hook.result.current.state.messages.orderedIdsByConversation.cm_1).toContain(
      'local:stale-cas'
    );
    expect(rebased.clientRequestId).not.toBe(staleRequestId);

    mocks.sendMessage.mockResolvedValueOnce({
      conversationId: 'cm_1',
      userMessageId: 'msg_user_retried',
      assistantMessageId: 'msg_assistant_retried',
      runId: 'run_retried',
      runStatus: 'QUEUED',
      branchVersion: 5,
      streamEndpoint: '/api/agent/runs/events',
    });
    await act(async () => {
      await hook.result.current.runner.retryUnsent(
        hook.result.current.state.messages.byId['local:stale-cas']
      );
    });

    expect(mocks.sendMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        clientRequestId: rebased.clientRequestId,
        baseAssistantMessageId: 'msg_other_client',
        expectedBranchVersion: 5,
      })
    );
    expect(hook.result.current.state.messages.byId.msg_user_retried).toBeDefined();
    hook.unmount();
  });

  it('网络歧义耗尽后保留本地 regenerate target，后续显式 send 可恢复', async () => {
    mocks.regenerateMessage.mockResolvedValue({
      conversationId: 'cm_1',
      sourceMessageId: 'msg_assistant_v1',
      assistantMessageId: 'msg_assistant_v2',
      runId: 'run_regenerated',
      runStatus: 'QUEUED',
      branchVersion: 1,
      streamEndpoint: '/api/agent/runs/events',
    });
    mocks.getRunStatus.mockResolvedValue(regeneratedCompletedSnapshot());
    mocks.listMessages.mockResolvedValue({
      items: [
        branchUserMessage(),
        branchAssistantMessage('msg_assistant_v1', 'run_v1', 'msg_user_branch_1', 1),
        branchAssistantMessage('msg_assistant_v2', 'run_regenerated', 'msg_user_branch_1', 2),
      ],
      nextBeforeMessageId: null,
    });
    mocks.getConversation.mockResolvedValue(branchConversation('msg_assistant_v1', 1));
    mocks.adoptConversationBranch.mockRejectedValue(
      new AgentClientError('网络不可达', { kind: 'NETWORK' })
    );
    const hook = renderHook(
      () => ({
        runner: useAgentRun('cm_1'),
        state: useAgentState(),
        dispatch: useAgentDispatch(),
      }),
      { wrapper }
    );
    act(() => {
      hook.result.current.dispatch({
        type: 'CONVERSATION_CREATED',
        conversation: branchConversation('msg_assistant_v1', 1),
      });
      loadBranchMessages(hook.result.current.dispatch);
    });
    await act(async () => {
      await hook.result.current.runner.regenerate('msg_assistant_v1');
    });
    const streamOptions = mocks.streamAgentRun.mock.calls[0][0] as StreamAgentRunOptions;
    const terminal = regeneratedCompletedEvent();
    act(() => {
      streamOptions.callbacks.onTerminal?.(terminal, {
        runId: 'run_regenerated',
        lastAppliedSequence: 1,
        lastEventId: terminal.eventId,
        connectionGeneration: 1,
      });
    });
    await waitFor(() =>
      expect(hook.result.current.state.runs.byId.run_regenerated.branchAdoption?.status).toBe(
        'UNCERTAIN'
      )
    );
    expect(mocks.adoptConversationBranch).toHaveBeenCalledTimes(2);

    mocks.sendMessage.mockResolvedValue({
      conversationId: 'cm_1',
      userMessageId: 'msg_user_recover',
      assistantMessageId: 'msg_assistant_recover',
      runId: 'run_recover',
      runStatus: 'QUEUED',
      branchVersion: 2,
      streamEndpoint: '/api/agent/runs/events',
    });
    await act(async () => {
      await hook.result.current.runner.send('明确沿本地 v2 继续');
    });

    expect(mocks.sendMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        baseAssistantMessageId: 'msg_assistant_v2',
        expectedBranchVersion: 1,
      })
    );
    await waitFor(() =>
      expect(hook.result.current.state.runs.byId.run_regenerated.branchAdoption?.status).toBe(
        'ADOPTED'
      )
    );
    hook.unmount();
  });

  it('新建会话将手动模型偏好同时传给创建和首条消息', async () => {
    mocks.createConversation.mockResolvedValue({
      conversationId: 'cm_new',
      status: 'ACTIVE',
      createdAt: '2026-08-07T01:00:00.000Z',
    });
    mocks.sendMessage.mockResolvedValue({
      conversationId: 'cm_new',
      userMessageId: 'msg_user_new',
      assistantMessageId: 'msg_assistant_new',
      runId: 'run_new',
      runStatus: 'QUEUED',
      branchVersion: 0,
      streamEndpoint: '/api/agent/runs/events',
    });
    const hook = renderHook(
      () =>
        useAgentRun(null, {
          preferredModel: 'research-fast-v1',
          reasoningEffort: 'HIGH',
        }),
      { wrapper: newConversationWrapper }
    );

    let accepted = false;
    await act(async () => {
      accepted = await hook.result.current.send('分析贵州茅台');
    });

    expect(accepted).toBe(true);
    expect(mocks.createConversation).toHaveBeenCalledWith({
      clientRequestId: expect.any(String),
      title: '分析贵州茅台',
      modelPolicy: 'MANUAL',
      preferredModel: 'research-fast-v1',
      reasoningEffort: 'HIGH',
      researchDepth: 'STANDARD',
      answerDetail: 'STANDARD',
    });
    expect(mocks.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'cm_new',
        modelPolicy: 'MANUAL',
      })
    );
    hook.unmount();
  });
});
