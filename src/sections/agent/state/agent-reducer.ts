import type { AgentRunStatus } from 'src/types/agent/generated';

import { AGENT_RUN_STATUSES } from 'src/types/agent/generated';

import { toolDisplayLabel } from '../lib/evidence-display';
import { appendThinkingEvent } from '../lib/thinking-history';
import { upsertDiagnostic, projectModelEvent } from '../lib/model-diagnostic';
import {
  messageStatusForRun,
  isTerminalRunStatus,
  isAgentThinkingEvent,
  TERMINAL_RUN_STATUSES,
  isAgentReasoningDeltaEvent,
} from './agent-state.types';

import type {
  AgentState,
  AgentAction,
  AgentToolActivity,
  AgentMessageEntity,
  AgentRunProjection,
  AgentMessageSnapshot,
  AgentConversationEntity,
  AgentConversationLoadState,
  AgentMessageProjectionState,
} from './agent-state.types';

const EMPTY_LOAD: AgentConversationLoadState = {
  detailStatus: 'idle',
  messagesStatus: 'idle',
  historyStatus: 'idle',
  detailError: null,
  messagesError: null,
  historyError: null,
  detailGeneration: 0,
  messagesGeneration: 0,
  nextBeforeMessageId: null,
  messageProjection: null,
};

export function createInitialAgentState(initialConversationId: string | null = null): AgentState {
  return {
    conversations: { byId: {}, orderedIds: [] },
    messages: { byId: {}, orderedIdsByConversation: {} },
    runs: { byId: {}, activeRunIdByConversation: {} },
    currentConversationId: initialConversationId,
    selectionGeneration: 0,
    list: {
      status: 'idle',
      error: null,
      generation: 0,
      nextCursor: null,
      loadingMore: false,
    },
    loadsByConversation: {},
    staleConversationIds: [],
  };
}

function mergeConversation(
  current: AgentConversationEntity | undefined,
  incoming: AgentConversationEntity
): AgentConversationEntity {
  if (!current) return incoming;
  if (
    current.statusVersion !== undefined &&
    incoming.statusVersion !== undefined &&
    incoming.statusVersion < current.statusVersion
  ) {
    return current;
  }

  const currentUpdatedAt = Date.parse(current.updatedAt);
  const incomingUpdatedAt = Date.parse(incoming.updatedAt);
  if (
    Number.isFinite(currentUpdatedAt) &&
    Number.isFinite(incomingUpdatedAt) &&
    incomingUpdatedAt < currentUpdatedAt
  ) {
    return { ...incoming, ...current };
  }
  const merged = { ...current, ...incoming };
  return incoming.branchVersion < current.branchVersion
    ? {
        ...merged,
        activeLeafMessageId: current.activeLeafMessageId,
        branchVersion: current.branchVersion,
      }
    : merged;
}

function loadFor(state: AgentState, conversationId: string): AgentConversationLoadState {
  return state.loadsByConversation[conversationId] ?? EMPTY_LOAD;
}

function replaceMessageIdentity(
  state: AgentState,
  conversationId: string,
  oldId: string,
  message: AgentMessageEntity
): AgentState['messages'] {
  const byId = { ...state.messages.byId };
  delete byId[oldId];
  byId[message.messageId] = message;

  const currentOrder = state.messages.orderedIdsByConversation[conversationId] ?? [];
  const nextOrder = currentOrder.map((id) => (id === oldId ? message.messageId : id));
  return {
    byId,
    orderedIdsByConversation: {
      ...state.messages.orderedIdsByConversation,
      [conversationId]: [...new Set(nextOrder)],
    },
  };
}

// 查询历史失败详情、停止回执与流终态都可能晚于同会话的新任务。
function clearFinishedRun(
  active: AgentState['runs']['activeRunIdByConversation'],
  { runId, conversationId, status }: Pick<AgentRunProjection, 'runId' | 'conversationId' | 'status'>
) {
  if (active[conversationId] !== runId || !isTerminalRunStatus(status)) return active;
  const next = { ...active };
  delete next[conversationId];
  return next;
}

function asRunStatus(status: string): AgentRunStatus | null {
  return AGENT_RUN_STATUSES.includes(status as AgentRunStatus) ? (status as AgentRunStatus) : null;
}

function findActiveRun(items: AgentMessageSnapshot[]) {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    const status = item.run ? asRunStatus(item.run.status) : null;
    if (item.run && status && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(status)) {
      return { item, run: item.run, status };
    }
  }
  return null;
}

function discoverRun(
  runs: AgentState['runs'],
  action: Extract<AgentAction, { type: 'RUN_DISCOVERED' }>
): AgentState['runs'] {
  const existing = runs.byId[action.runId];
  if (existing && isTerminalRunStatus(existing.status) && !isTerminalRunStatus(action.status))
    return runs;
  const run =
    existing ??
    createRun(
      action.runId,
      action.conversationId,
      action.assistantMessageId,
      action.status,
      action.statusVersion
    );
  return {
    byId: { ...runs.byId, [run.runId]: run },
    activeRunIdByConversation: isTerminalRunStatus(action.status)
      ? clearFinishedRun(runs.activeRunIdByConversation, action)
      : { ...runs.activeRunIdByConversation, [run.conversationId]: run.runId },
  };
}

function createRun(
  runId: string,
  conversationId: string,
  assistantMessageId: string,
  status: AgentRunProjection['status'],
  statusVersion = 1
): AgentRunProjection {
  return {
    runId,
    conversationId,
    assistantMessageId,
    status,
    statusVersion,
    canCancel: status === 'QUEUED' || status === 'RUNNING',
    currentStep: null,
    latestEventSequence: 0,
    latestPersistedEventSequence: 0,
    connectionGeneration: 0,
    connectionState: 'IDLE',
    reconnects: 0,
    stageLabel:
      status === 'CANCEL_REQUESTED' ? '正在停止' : status === 'QUEUED' ? '等待开始' : '正在研究',
    needsFinalSnapshot: false,
    finalSnapshotError: null,
    cancelRequested: status === 'CANCEL_REQUESTED',
  };
}

function assistantPlaceholder(
  conversationId: string,
  messageId: string,
  runId: string,
  status: AgentRunProjection['status'],
  createdAt: string,
  contextParentMessageId: string | null,
  baseAssistantMessageId: string | null,
  expectedBranchVersion: number
): AgentMessageEntity {
  return {
    messageId,
    conversationId,
    role: 'ASSISTANT',
    status: messageStatusForRun(status),
    contentText: '',
    contentBlocks: [],
    citations: [],
    version: 1,
    parentMessageId: contextParentMessageId,
    contextParentMessageId,
    modelName: null,
    run: { runId, status, statusVersion: 1, endedAt: null },
    createdAt,
    completedAt: null,
    baseAssistantMessageId,
    expectedBranchVersion,
  };
}

function withMessage(
  state: AgentState,
  conversationId: string,
  message: AgentMessageEntity
): AgentState['messages'] {
  const order = state.messages.orderedIdsByConversation[conversationId] ?? [];
  return {
    byId: { ...state.messages.byId, [message.messageId]: message },
    orderedIdsByConversation: {
      ...state.messages.orderedIdsByConversation,
      [conversationId]: order.includes(message.messageId) ? order : [...order, message.messageId],
    },
  };
}

function mergeMessages(
  state: AgentState,
  conversationId: string,
  items: AgentMessageEntity[],
  mode: 'replace' | 'prepend' | 'refresh',
  authoritative: boolean,
  projection: AgentMessageProjectionState
): AgentState['messages'] {
  const byId = { ...state.messages.byId };
  const incomingIds: string[] = [];

  items.forEach((incoming) => {
    const existing = byId[incoming.messageId];
    const keepStreamingText =
      !authoritative &&
      existing?.status === 'STREAMING' &&
      (existing.contentText?.length ?? 0) > (incoming.contentText?.length ?? 0);
    byId[incoming.messageId] = keepStreamingText
      ? { ...incoming, contentText: existing.contentText, status: existing.status }
      : { ...existing, ...incoming };
    incomingIds.push(incoming.messageId);
  });

  const currentIds = state.messages.orderedIdsByConversation[conversationId] ?? [];
  const localOrPendingIds = currentIds.filter((id) => {
    if (incomingIds.includes(id)) return false;
    const message = byId[id];
    if (message?.localId === undefined && message?.status !== 'PENDING') return false;
    return isFrozenOptimisticTailCompatible(message, projection);
  });
  const orderedIds =
    mode === 'prepend'
      ? [...incomingIds, ...currentIds]
      : mode === 'refresh'
        ? [...incomingIds, ...localOrPendingIds]
        : [...incomingIds, ...localOrPendingIds];

  return {
    byId,
    orderedIdsByConversation: {
      ...state.messages.orderedIdsByConversation,
      [conversationId]: [...new Set(orderedIds)],
    },
  };
}

function isFrozenOptimisticTailCompatible(
  message: AgentMessageEntity,
  projection: AgentMessageProjectionState
): boolean {
  if (!projection.lineageComplete || !projection.isActiveBranch) return false;
  if (message.expectedBranchVersion === undefined) return false;
  return (
    message.expectedBranchVersion === projection.branchVersion &&
    (message.baseAssistantMessageId ?? null) === projection.activeLeafMessageId
  );
}

function mergeProjection(
  current: AgentMessageProjectionState | null,
  incoming: AgentMessageProjectionState,
  mode: 'replace' | 'prepend' | 'refresh'
): AgentMessageProjectionState {
  if (
    mode !== 'prepend' ||
    !current ||
    current.projection !== incoming.projection ||
    current.branchVersion !== incoming.branchVersion ||
    current.activeLeafMessageId !== incoming.activeLeafMessageId ||
    current.displayLeafMessageId !== incoming.displayLeafMessageId
  ) {
    return incoming;
  }
  const groups = new Map(current.siblingGroups.map((group) => [group.parentMessageId, group]));
  incoming.siblingGroups.forEach((group) => groups.set(group.parentMessageId, group));
  return { ...incoming, siblingGroups: [...groups.values()] };
}

function reconcileFinalMessageSnapshots(
  runs: AgentState['runs'],
  items: AgentMessageEntity[]
): AgentState['runs'] {
  let byId = runs.byId;

  items.forEach((message) => {
    if (!message.run || !isTerminalRunStatus(message.run.status)) return;
    const run = byId[message.run.runId];
    if (!run || run.assistantMessageId !== message.messageId) return;
    if (!run.needsFinalSnapshot && !run.finalSnapshotError) return;
    if (byId === runs.byId) byId = { ...runs.byId };
    byId[run.runId] = {
      ...run,
      needsFinalSnapshot: false,
      finalSnapshotError: null,
    };
  });

  return byId === runs.byId ? runs : { ...runs, byId };
}

function updateRunMessage(
  messages: AgentState['messages'],
  run: AgentRunProjection,
  patch: Partial<AgentMessageEntity>
): AgentState['messages'] {
  const message = messages.byId[run.assistantMessageId];
  if (!message) return messages;
  return {
    ...messages,
    byId: {
      ...messages.byId,
      [message.messageId]: { ...message, ...patch },
    },
  };
}

function updateToolActivity(
  run: AgentRunProjection,
  toolCallId: string,
  patch: Partial<AgentToolActivity>
): AgentToolActivity[] {
  const activities = run.toolActivities ?? [];
  const index = activities.findIndex((item) => item.toolCallId === toolCallId);
  if (index < 0) return activities;
  return activities.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item));
}

export function agentReducer(state: AgentState, action: AgentAction): AgentState {
  switch (action.type) {
    case 'CONVERSATION_SELECTED':
      if (state.currentConversationId === action.conversationId) return state;
      return {
        ...state,
        currentConversationId: action.conversationId,
        selectionGeneration: state.selectionGeneration + 1,
      };

    case 'CONVERSATION_LIST_REQUESTED':
      return {
        ...state,
        list: {
          ...state.list,
          status: action.append && state.list.status === 'ready' ? 'ready' : 'loading',
          error: null,
          generation: action.generation,
          loadingMore: action.append,
          failedAppend: false,
        },
      };

    case 'CONVERSATION_LIST_SUCCEEDED': {
      if (state.list.generation !== action.generation) return state;
      const byId = { ...state.conversations.byId };
      action.items.forEach((item) => {
        byId[item.conversationId] = mergeConversation(byId[item.conversationId], item);
      });
      const incomingIds = action.items.map((item) => item.conversationId);
      const orderedIds = action.append
        ? [...new Set([...state.conversations.orderedIds, ...incomingIds])]
        : incomingIds;
      return {
        ...state,
        conversations: { byId, orderedIds },
        list: {
          ...state.list,
          status: 'ready',
          error: null,
          nextCursor: action.nextCursor,
          loadingMore: false,
        },
      };
    }

    case 'CONVERSATION_LIST_FAILED':
      if (state.list.generation !== action.generation) return state;
      return {
        ...state,
        list: {
          ...state.list,
          status: 'error',
          error: action.error,
          failedAppend: state.list.loadingMore,
          loadingMore: false,
        },
      };

    case 'CONVERSATION_CREATED':
      return {
        ...state,
        conversations: {
          byId: {
            ...state.conversations.byId,
            [action.conversation.conversationId]: action.conversation,
          },
          orderedIds: [
            action.conversation.conversationId,
            ...state.conversations.orderedIds.filter(
              (id) => id !== action.conversation.conversationId
            ),
          ],
        },
        currentConversationId: action.conversation.conversationId,
        selectionGeneration: state.selectionGeneration + 1,
      };

    case 'CONVERSATION_DETAIL_REQUESTED': {
      const current = loadFor(state, action.conversationId);
      return {
        ...state,
        loadsByConversation: {
          ...state.loadsByConversation,
          [action.conversationId]: {
            ...current,
            detailStatus: 'loading',
            detailGeneration: action.generation,
            detailError: null,
          },
        },
      };
    }

    case 'CONVERSATION_DETAIL_SUCCEEDED': {
      const current = loadFor(state, action.conversationId);
      if (current.detailGeneration !== action.generation) return state;
      return {
        ...state,
        conversations: {
          byId: {
            ...state.conversations.byId,
            [action.conversationId]: mergeConversation(
              state.conversations.byId[action.conversationId],
              action.conversation
            ),
          },
          orderedIds: state.conversations.orderedIds.includes(action.conversationId)
            ? state.conversations.orderedIds
            : [action.conversationId, ...state.conversations.orderedIds],
        },
        loadsByConversation: {
          ...state.loadsByConversation,
          [action.conversationId]: { ...current, detailStatus: 'ready', detailError: null },
        },
        staleConversationIds: state.staleConversationIds.filter(
          (id) => id !== action.conversationId
        ),
      };
    }

    case 'CONVERSATION_DETAIL_FAILED': {
      const current = loadFor(state, action.conversationId);
      if (current.detailGeneration !== action.generation) return state;
      return {
        ...state,
        loadsByConversation: {
          ...state.loadsByConversation,
          [action.conversationId]: {
            ...current,
            detailStatus: 'error',
            detailError: action.error,
          },
        },
      };
    }

    case 'MESSAGES_REQUESTED': {
      const current = loadFor(state, action.conversationId);
      return {
        ...state,
        loadsByConversation: {
          ...state.loadsByConversation,
          [action.conversationId]: {
            ...current,
            messagesGeneration: action.generation,
            retryConflict: false,
            ...(action.mode === 'prepend'
              ? { historyStatus: 'loading', historyError: null }
              : {
                  messagesStatus: 'loading',
                  messagesError: null,
                  historyStatus: 'idle',
                  historyError: null,
                  failedRuns: undefined,
                }),
          },
        },
      };
    }

    case 'MESSAGES_SUCCEEDED': {
      const current = loadFor(state, action.conversationId);
      if (current.messagesGeneration !== action.generation) return state;
      const conversation = state.conversations.byId[action.conversationId];
      const projection: AgentMessageProjectionState =
        action.projection ??
        ({
          projection: 'ACTIVE_BRANCH',
          activeLeafMessageId: conversation?.activeLeafMessageId ?? null,
          branchVersion: conversation?.branchVersion ?? 0,
          displayLeafMessageId: conversation?.activeLeafMessageId ?? null,
          lineageComplete: true,
          isActiveBranch: true,
          displayBranchCompatible: true,
          canAdoptDisplay: false,
          siblingGroups: [],
        } satisfies AgentMessageProjectionState);
      const conflictsWithKnownBranch = Boolean(
        conversation &&
          (projection.branchVersion < conversation.branchVersion ||
            (projection.branchVersion === conversation.branchVersion &&
              conversation.activeLeafMessageId !== null &&
              projection.activeLeafMessageId !== conversation.activeLeafMessageId))
      );
      if (conflictsWithKnownBranch) {
        return {
          ...state,
          loadsByConversation: {
            ...state.loadsByConversation,
            [action.conversationId]: {
              ...current,
              messagesStatus: 'error',
              historyStatus: 'idle',
              retryConflict: action.retryConflict,
              messagesError: '消息快照与当前会话分支不一致，请重新加载',
              nextBeforeMessageId: null,
            },
          },
        };
      }
      const items = action.items.map((item) => ({
        ...item,
        conversationId: action.conversationId,
      }));
      let runs = reconcileFinalMessageSnapshots(state.runs, items);
      let failedRuns = current.failedRuns;
      if (action.discoverRuns) {
        const active = findActiveRun(items);
        const currentRunId = runs.activeRunIdByConversation[action.conversationId];
        if (active && (!currentRunId || currentRunId === active.run.runId))
          runs = discoverRun(runs, {
            type: 'RUN_DISCOVERED',
            conversationId: action.conversationId,
            runId: active.run.runId,
            assistantMessageId: active.item.messageId,
            status: active.status,
            statusVersion: active.run.statusVersion,
          });
        const failures = new Map<string, string>();
        for (const item of items)
          if (item.run?.status === 'FAILED') failures.set(item.run.runId, item.messageId);
        failedRuns = Array.from(failures, ([runId, assistantMessageId]) => ({
          runId,
          assistantMessageId,
        }));
      }
      return {
        ...state,
        messages: mergeMessages(
          state,
          action.conversationId,
          items,
          action.mode,
          action.authoritative ?? false,
          projection
        ),
        conversations: state.conversations.byId[action.conversationId]
          ? {
              ...state.conversations,
              byId: {
                ...state.conversations.byId,
                [action.conversationId]: {
                  ...state.conversations.byId[action.conversationId]!,
                  activeLeafMessageId: projection.activeLeafMessageId,
                  branchVersion: projection.branchVersion,
                },
              },
            }
          : state.conversations,
        runs,
        loadsByConversation: {
          ...state.loadsByConversation,
          [action.conversationId]: {
            ...current,
            ...(action.mode === 'prepend'
              ? { historyStatus: 'ready', historyError: null }
              : { messagesStatus: 'ready', messagesError: null }),
            failedRuns,
            nextBeforeMessageId: action.nextBeforeMessageId,
            messageProjection: mergeProjection(current.messageProjection, projection, action.mode),
          },
        },
      };
    }

    case 'MESSAGES_FAILED': {
      const current = loadFor(state, action.conversationId);
      if (current.messagesGeneration !== action.generation) return state;
      return {
        ...state,
        loadsByConversation: {
          ...state.loadsByConversation,
          [action.conversationId]: {
            ...current,
            ...(action.mode === 'prepend'
              ? { historyStatus: 'error', historyError: action.error }
              : { messagesStatus: 'error', messagesError: action.error }),
          },
        },
      };
    }

    case 'MESSAGE_CURSOR_INVALIDATED': {
      const current = loadFor(state, action.conversationId);
      if (current.messagesGeneration !== action.generation) return state;
      return {
        ...state,
        loadsByConversation: {
          ...state.loadsByConversation,
          [action.conversationId]: {
            ...current,
            historyStatus: 'idle',
            historyError: null,
            nextBeforeMessageId: null,
          },
        },
      };
    }

    case 'OPTIMISTIC_USER_MESSAGE_ADDED':
      return {
        ...state,
        messages: withMessage(state, action.conversationId, action.message),
      };

    case 'MESSAGE_SEND_CONFIRMED': {
      const local = state.messages.byId[action.localMessageId];
      if (!local) return state;
      const confirmedUser: AgentMessageEntity = {
        ...local,
        messageId: action.response.userMessageId,
        status: 'COMPLETED',
        deliveryStatus: undefined,
        localId: action.localMessageId,
        expectedBranchVersion: action.response.branchVersion,
      };
      let messages = replaceMessageIdentity(
        state,
        action.conversationId,
        action.localMessageId,
        confirmedUser
      );
      const placeholder = assistantPlaceholder(
        action.conversationId,
        action.response.assistantMessageId,
        action.response.runId,
        action.response.runStatus,
        new Date().toISOString(),
        action.response.userMessageId,
        local.baseAssistantMessageId ?? null,
        action.response.branchVersion
      );
      const order = messages.orderedIdsByConversation[action.conversationId] ?? [];
      messages = {
        byId: { ...messages.byId, [placeholder.messageId]: placeholder },
        orderedIdsByConversation: {
          ...messages.orderedIdsByConversation,
          [action.conversationId]: order.includes(placeholder.messageId)
            ? order
            : [...order, placeholder.messageId],
        },
      };
      const run = createRun(
        action.response.runId,
        action.conversationId,
        action.response.assistantMessageId,
        action.response.runStatus
      );
      const conversation = state.conversations.byId[action.conversationId];
      const conversations = conversation
        ? {
            ...state.conversations,
            byId: {
              ...state.conversations.byId,
              [action.conversationId]: {
                ...conversation,
                branchVersion: action.response.branchVersion,
                ...(local.baseAssistantMessageId === undefined
                  ? {}
                  : { activeLeafMessageId: local.baseAssistantMessageId }),
              },
            },
          }
        : state.conversations;
      return {
        ...state,
        conversations,
        messages,
        runs: {
          byId: { ...state.runs.byId, [run.runId]: run },
          activeRunIdByConversation: {
            ...state.runs.activeRunIdByConversation,
            [action.conversationId]: run.runId,
          },
        },
      };
    }

    case 'MESSAGE_SEND_FAILED': {
      const message = state.messages.byId[action.localMessageId];
      if (!message) return state;
      return {
        ...state,
        messages: {
          ...state.messages,
          byId: {
            ...state.messages.byId,
            [action.localMessageId]: {
              ...message,
              status: 'FAILED',
              deliveryStatus: 'UNSENT',
            },
          },
        },
      };
    }

    case 'MESSAGE_BRANCH_REBASED': {
      const message = state.messages.byId[action.localMessageId];
      if (!message?.localId) return state;
      const rebasedMessage = { ...message };
      delete rebasedMessage.branchAdoptionRunId;
      return {
        ...state,
        messages: {
          ...state.messages,
          byId: {
            ...state.messages.byId,
            [action.localMessageId]: {
              ...rebasedMessage,
              clientRequestId: action.clientRequestId,
              contextParentMessageId: action.baseAssistantMessageId,
              baseAssistantMessageId: action.baseAssistantMessageId,
              expectedBranchVersion: action.expectedBranchVersion,
            },
          },
        },
      };
    }

    case 'MESSAGE_RETRY_REQUESTED': {
      const message = state.messages.byId[action.messageId];
      if (!message || !message.clientRequestId) return state;
      return {
        ...state,
        messages: {
          ...state.messages,
          byId: {
            ...state.messages.byId,
            [action.messageId]: {
              ...message,
              status: 'PENDING',
              deliveryStatus: 'SENDING',
            },
          },
        },
      };
    }

    case 'RUN_REGENERATION_CONFIRMED': {
      const run: AgentRunProjection = {
        ...createRun(
          action.response.runId,
          action.conversationId,
          action.response.assistantMessageId,
          action.response.runStatus
        ),
        ...('sourceMessageId' in action.response
          ? {
              branchAdoption: {
                targetMessageId: action.response.assistantMessageId,
                expectedBranchVersion: action.response.branchVersion,
                status: 'PENDING' as const,
              },
            }
          : {}),
      };
      const placeholder = assistantPlaceholder(
        action.conversationId,
        action.response.assistantMessageId,
        action.response.runId,
        action.response.runStatus,
        action.createdAt,
        action.contextParentMessageId,
        action.baseAssistantMessageId,
        action.expectedBranchVersion
      );
      const conversation = state.conversations.byId[action.conversationId];
      const currentOrder = state.messages.orderedIdsByConversation[action.conversationId] ?? [];
      const triggerIndex = currentOrder.indexOf(action.contextParentMessageId ?? '');
      const sourceIndex = currentOrder.indexOf(action.sourceMessageId);
      const branchPrefix =
        triggerIndex >= 0 && sourceIndex > triggerIndex
          ? currentOrder.slice(0, triggerIndex + 1)
          : [];
      const visibleIds = new Set(branchPrefix);
      const currentLoad = loadFor(state, action.conversationId);
      const currentProjection = currentLoad.messageProjection;
      const regeneratedProjection = currentProjection
        ? {
            ...currentProjection,
            branchVersion: action.response.branchVersion,
            displayLeafMessageId: placeholder.messageId,
            lineageComplete:
              currentProjection.lineageComplete && triggerIndex >= 0 && sourceIndex > triggerIndex,
            isActiveBranch: false,
            displayBranchCompatible: true,
            canAdoptDisplay: false,
            siblingGroups: currentProjection.siblingGroups.filter((group) =>
              visibleIds.has(group.selectedMessageId)
            ),
          }
        : null;
      const conversations = conversation
        ? {
            ...state.conversations,
            byId: {
              ...state.conversations.byId,
              [action.conversationId]: {
                ...conversation,
                branchVersion: action.response.branchVersion,
              },
            },
          }
        : state.conversations;
      return {
        ...state,
        conversations,
        messages: {
          byId: { ...state.messages.byId, [placeholder.messageId]: placeholder },
          orderedIdsByConversation: {
            ...state.messages.orderedIdsByConversation,
            [action.conversationId]: [...branchPrefix, placeholder.messageId],
          },
        },
        loadsByConversation: regeneratedProjection
          ? {
              ...state.loadsByConversation,
              [action.conversationId]: {
                ...currentLoad,
                messageProjection: regeneratedProjection,
              },
            }
          : state.loadsByConversation,
        runs: {
          byId: { ...state.runs.byId, [run.runId]: run },
          activeRunIdByConversation: {
            ...state.runs.activeRunIdByConversation,
            [action.conversationId]: run.runId,
          },
        },
      };
    }

    case 'RUN_BRANCH_ADOPTION_STARTED': {
      const run = state.runs.byId[action.runId];
      if (!run?.branchAdoption || run.branchAdoption.status !== 'PENDING') return state;
      return {
        ...state,
        runs: {
          ...state.runs,
          byId: {
            ...state.runs.byId,
            [action.runId]: {
              ...run,
              branchAdoption: { ...run.branchAdoption, status: 'ADOPTING' },
            },
          },
        },
      };
    }

    case 'RUN_BRANCH_ADOPTION_RESOLVED': {
      const run = state.runs.byId[action.runId];
      const conversation = state.conversations.byId[action.conversationId];
      const currentLoad = loadFor(state, action.conversationId);
      const currentProjection = currentLoad.messageProjection;
      const adoptedProjection =
        currentProjection?.displayLeafMessageId === action.activeLeafMessageId
          ? {
              ...currentProjection,
              activeLeafMessageId: action.activeLeafMessageId,
              branchVersion: action.branchVersion,
              isActiveBranch: true,
              displayBranchCompatible: true,
              canAdoptDisplay: false,
              siblingGroups: currentProjection.siblingGroups.map((group) => ({
                ...group,
                activeMessageId: group.selectedMessageId,
                versions: group.versions.map((version) => ({
                  ...version,
                  isActive: version.isDisplayed,
                  canAdopt: version.status === 'COMPLETED' && !version.isDisplayed,
                })),
              })),
            }
          : null;
      return {
        ...state,
        conversations: conversation
          ? {
              ...state.conversations,
              byId: {
                ...state.conversations.byId,
                [action.conversationId]: {
                  ...conversation,
                  activeLeafMessageId: action.activeLeafMessageId,
                  branchVersion: action.branchVersion,
                },
              },
            }
          : state.conversations,
        loadsByConversation: adoptedProjection
          ? {
              ...state.loadsByConversation,
              [action.conversationId]: {
                ...currentLoad,
                messageProjection: adoptedProjection,
              },
            }
          : state.loadsByConversation,
        runs: run?.branchAdoption
          ? {
              ...state.runs,
              byId: {
                ...state.runs.byId,
                [action.runId]: {
                  ...run,
                  branchAdoption: { ...run.branchAdoption, status: 'ADOPTED' },
                },
              },
            }
          : state.runs,
      };
    }

    case 'RUN_BRANCH_ADOPTION_CONFLICTED': {
      const run = state.runs.byId[action.runId];
      if (!run?.branchAdoption) return state;
      return {
        ...state,
        runs: {
          ...state.runs,
          byId: {
            ...state.runs.byId,
            [action.runId]: {
              ...run,
              branchAdoption: { ...run.branchAdoption, status: 'CONFLICT' },
            },
          },
        },
      };
    }

    case 'RUN_BRANCH_ADOPTION_UNCERTAIN': {
      const run = state.runs.byId[action.runId];
      if (!run?.branchAdoption) return state;
      return {
        ...state,
        runs: {
          ...state.runs,
          byId: {
            ...state.runs.byId,
            [action.runId]: {
              ...run,
              branchAdoption: { ...run.branchAdoption, status: 'UNCERTAIN' },
            },
          },
        },
      };
    }

    case 'RUN_BRANCH_ADOPTION_ABANDONED': {
      const run = state.runs.byId[action.runId];
      if (!run?.branchAdoption) return state;
      return {
        ...state,
        runs: {
          ...state.runs,
          byId: {
            ...state.runs.byId,
            [action.runId]: {
              ...run,
              branchAdoption: { ...run.branchAdoption, status: 'ABANDONED' },
            },
          },
        },
      };
    }

    case 'RUN_DISCOVERED':
      return { ...state, runs: discoverRun(state.runs, action) };

    case 'RUN_STATUS_RECEIVED': {
      const existing = state.runs.byId[action.snapshot.runId];
      if (existing && action.snapshot.statusVersion < existing.statusVersion) return state;
      if (existing && TERMINAL_RUN_STATUSES.has(existing.status)) {
        if (!TERMINAL_RUN_STATUSES.has(action.snapshot.status)) return state;
      }
      const assistantMessageId = action.assistantMessageId ?? existing?.assistantMessageId;
      if (!assistantMessageId) return state;
      const snapshotTerminal = TERMINAL_RUN_STATUSES.has(action.snapshot.status);
      const cancelRequested =
        action.snapshot.status === 'CANCEL_REQUESTED' ||
        (!snapshotTerminal &&
          existing?.cancelRequested === true &&
          existing.status !== 'CANCEL_REQUESTED');
      const existingTerminal = existing ? TERMINAL_RUN_STATUSES.has(existing.status) : false;
      const run: AgentRunProjection = {
        ...(existing ??
          createRun(
            action.snapshot.runId,
            action.snapshot.conversationId,
            assistantMessageId,
            action.snapshot.status,
            action.snapshot.statusVersion
          )),
        assistantMessageId,
        status: action.snapshot.status,
        statusVersion: action.snapshot.statusVersion,
        canCancel: action.snapshot.canCancel,
        canRetry: action.snapshot.status === 'FAILED' ? action.snapshot.canRetry : undefined,
        currentStep: action.snapshot.currentStep,
        latestEventSequence: existing?.latestEventSequence ?? 0,
        latestPersistedEventSequence: Math.max(
          existing?.latestPersistedEventSequence ?? existing?.latestEventSequence ?? 0,
          action.snapshot.latestEventSequence
        ),
        errorCode: action.snapshot.errorCode,
        errorMessage: action.snapshot.errorMessage,
        failureDiagnostics: action.snapshot.failureDiagnostics,
        retryable: action.snapshot.errorRetryable ?? existing?.retryable,
        recommendedActions: action.snapshot.recommendedActions,
        cancelRequested,
        needsFinalSnapshot: snapshotTerminal
          ? existingTerminal
            ? (existing?.needsFinalSnapshot ?? true)
            : true
          : false,
        finalSnapshotError:
          snapshotTerminal && existingTerminal ? (existing?.finalSnapshotError ?? null) : null,
        stageLabel: cancelRequested
          ? '正在停止'
          : (action.snapshot.currentStep?.stepKey ?? (snapshotTerminal ? '研究结束' : '正在研究')),
      };
      const active = snapshotTerminal
        ? clearFinishedRun(state.runs.activeRunIdByConversation, run)
        : { ...state.runs.activeRunIdByConversation, [run.conversationId]: run.runId };
      return {
        ...state,
        messages: updateRunMessage(state.messages, run, {
          status: messageStatusForRun(run.status),
          run: {
            runId: run.runId,
            status: run.status,
            statusVersion: run.statusVersion,
            endedAt: action.snapshot.endedAt,
          },
          completedAt: action.snapshot.endedAt,
        }),
        runs: { byId: { ...state.runs.byId, [run.runId]: run }, activeRunIdByConversation: active },
      };
    }

    case 'RUN_CONNECTION_CHANGED': {
      const run = state.runs.byId[action.runId];
      if (!run || action.connectionGeneration < run.connectionGeneration) return state;
      return {
        ...state,
        runs: {
          ...state.runs,
          byId: {
            ...state.runs.byId,
            [run.runId]: {
              ...run,
              connectionGeneration: action.connectionGeneration,
              connectionState: action.connectionState,
              reconnects: action.reconnects ?? run.reconnects,
              errorMessage: action.errorMessage ?? run.errorMessage,
            },
          },
        },
      };
    }

    case 'RUN_EVENT_ACCEPTED': {
      const run = state.runs.byId[action.event.runId];
      if (!run || action.event.conversationId !== run.conversationId) return state;
      if (action.connectionGeneration !== run.connectionGeneration) return state;
      if (action.event.sequence !== run.latestEventSequence + 1) return state;

      let nextRun: AgentRunProjection = {
        ...run,
        latestEventSequence: action.event.sequence,
        latestPersistedEventSequence: Math.max(
          run.latestPersistedEventSequence,
          action.event.sequence
        ),
        lastEventId: action.event.eventId,
        errorMessage: null,
      };
      if (isAgentThinkingEvent(action.event)) {
        nextRun = {
          ...nextRun,
          thinkingEvents: appendThinkingEvent(nextRun.thinkingEvents, action.event),
        };
      }
      let messages = state.messages;

      switch (action.event.type) {
        case 'message.created': {
          const messageId = action.event.messageId ?? action.event.payload.messageId;
          if (!messages.byId[messageId]) {
            messages = withMessage({ ...state, messages }, run.conversationId, {
              messageId,
              conversationId: run.conversationId,
              role: action.event.payload.role,
              status: action.event.payload.status,
              contentText: '',
              contentBlocks: [],
              citations: [],
              version: 1,
              parentMessageId: null,
              modelName: null,
              run: {
                runId: run.runId,
                status: run.status,
                statusVersion: run.statusVersion,
                endedAt: null,
              },
              createdAt: action.event.occurredAt,
              completedAt: null,
            });
          }
          nextRun = { ...nextRun, assistantMessageId: messageId };
          break;
        }
        case 'agent.started':
          nextRun = { ...nextRun, status: 'RUNNING', canCancel: true, stageLabel: '正在规划研究' };
          break;
        case 'agent.planning':
          nextRun = {
            ...nextRun,
            stageLabel: '研究计划已生成',
            planSummary: action.event.payload.planSummary,
            planningDecision: action.event.payload.decision,
          };
          break;
        case 'agent.progress':
          nextRun = {
            ...nextRun,
            stageLabel: action.event.payload.label,
            progress: {
              label: action.event.payload.label,
              completed: action.event.payload.completed,
              total: action.event.payload.total,
            },
          };
          break;
        case 'context.compaction.started':
          nextRun = {
            ...nextRun,
            stageLabel: `正在整理历史会话以适配 ${action.event.payload.model}`,
            errorCode: undefined,
            errorMessage: null,
            retryable: undefined,
            modelActivity: undefined,
            draftPreview: undefined,
          };
          break;
        case 'context.compaction.completed':
          nextRun = {
            ...nextRun,
            stageLabel: '历史会话整理完成，正在继续处理',
            errorCode: undefined,
            errorMessage: null,
            retryable: undefined,
          };
          break;
        case 'context.compaction.failed':
          nextRun = {
            ...nextRun,
            stageLabel: '历史会话整理失败',
            errorCode: action.event.payload.code,
            errorMessage: action.event.payload.message,
            retryable: action.event.payload.retryable,
            modelActivity: undefined,
            draftPreview: undefined,
          };
          break;
        case 'tool.started': {
          const toolCall = action.event.payload;
          const toolDisplayName = toolDisplayLabel(toolCall.toolName, toolCall.toolDisplayName);
          nextRun = {
            ...nextRun,
            stageLabel: `正在调用 ${toolDisplayName}`,
            toolActivities: [
              ...(nextRun.toolActivities ?? []).filter(
                (item) => item.toolCallId !== toolCall.toolCallId
              ),
              {
                toolCallId: toolCall.toolCallId,
                toolName: toolCall.toolName,
                toolDisplayName,
                status: 'RUNNING' as const,
                attempt: toolCall.attempt,
                inputSummary: toolCall.inputSummary,
              },
            ],
          };
          break;
        }
        case 'tool.completed':
          nextRun = {
            ...nextRun,
            stageLabel: '数据处理完成',
            toolActivities: updateToolActivity(nextRun, action.event.payload.toolCallId, {
              status: 'COMPLETED',
              outputSummary: action.event.payload.outputSummary,
              rowCount: action.event.payload.rowCount,
              durationMs: action.event.payload.durationMs,
              error: undefined,
              willRetry: undefined,
            }),
          };
          break;
        case 'tool.failed':
          nextRun = {
            ...nextRun,
            stageLabel: action.event.payload.willRetry ? '数据调用重试中' : '部分数据调用失败',
            toolActivities: updateToolActivity(nextRun, action.event.payload.toolCallId, {
              status: 'FAILED',
              attempt: action.event.payload.attempt,
              error: action.event.payload.error,
              willRetry: action.event.payload.willRetry,
            }),
            errorCode: action.event.payload.error.code,
            errorMessage: action.event.payload.error.message,
            retryable: action.event.payload.error.retryable,
          };
          break;
        case 'model.started':
          nextRun = {
            ...nextRun,
            modelDiagnostics: projectModelEvent(nextRun.modelDiagnostics ?? [], action.event),
            modelActivity: undefined,
            ...(action.event.payload.purpose === 'SYNTHESIZE' ? { draftPreview: undefined } : {}),
            stageLabel:
              action.event.payload.purpose === 'PLAN'
                ? '正在规划研究'
                : action.event.payload.purpose === 'SUMMARIZE'
                  ? '正在整理历史会话'
                  : action.event.payload.purpose === 'VERIFY'
                    ? '正在核验研究结论'
                    : action.event.payload.purpose === 'CLASSIFY'
                      ? '正在理解研究问题'
                      : '正在组织研究结论',
          };
          break;
        case 'model.trace': {
          const trace = action.event.payload;
          nextRun = {
            ...nextRun,
            modelDiagnostics: projectModelEvent(nextRun.modelDiagnostics ?? [], action.event),
            stageLabel:
              trace.phase === 'REQUEST_DISPATCHED'
                ? '模型请求已发送，等待供应商响应'
                : trace.phase === 'FIRST_PROVIDER_CHUNK'
                  ? trace.chunkType === 'REASONING'
                    ? '模型正在思考'
                    : '模型正在生成结构化输出'
                  : trace.phase === 'STRUCTURED_REPAIR'
                    ? '模型输出格式校验失败，正在修复'
                    : '模型输出已接收，正在校验',
          };
          break;
        }
        case 'model.fallback':
          nextRun = {
            ...nextRun,
            stageLabel: `正在切换到 ${action.event.payload.toModel}`,
            modelActivity: undefined,
            draftPreview: undefined,
          };
          break;
        case 'model.activity':
          nextRun = {
            ...nextRun,
            modelDiagnostics: upsertDiagnostic(
              nextRun.modelDiagnostics ?? [],
              action.event.payload.modelCallId,
              {
                phase: 'REASONING',
                status: 'RUNNING',
              }
            ),
            stageLabel: nextRun.stageLabel.includes('历史会话')
              ? '模型正在整理历史会话'
              : '模型正在思考',
            modelActivity: action.event.payload,
          };
          break;
        case 'model.reasoning.delta':
          if (!isAgentReasoningDeltaEvent(action.event)) break;
          nextRun = {
            ...nextRun,
            modelDiagnostics: upsertDiagnostic(
              nextRun.modelDiagnostics ?? [],
              action.event.payload.modelCallId,
              {
                phase: 'REASONING',
                attempt: action.event.payload.attempt,
                status: 'RUNNING',
              }
            ),
            stageLabel: '模型正在思考',
            modelActivity: undefined,
          };
          break;
        case 'model.preview.reset':
          nextRun = {
            ...nextRun,
            modelDiagnostics: upsertDiagnostic(
              nextRun.modelDiagnostics ?? [],
              action.event.payload.modelCallId,
              {
                phase: 'DRAFT_STREAMING',
                attempt: action.event.payload.attempt,
                status: 'RUNNING',
              }
            ),
            stageLabel: '正在生成答案草稿',
            modelActivity: undefined,
            draftPreview: {
              modelCallId: action.event.payload.modelCallId,
              attempt: action.event.payload.attempt,
              text: '',
            },
          };
          break;
        case 'model.preview.delta': {
          const currentPreview = nextRun.draftPreview;
          const sameAttempt =
            currentPreview?.modelCallId === action.event.payload.modelCallId &&
            currentPreview.attempt === action.event.payload.attempt;
          const text =
            `${sameAttempt ? currentPreview.text : ''}${action.event.payload.delta}`.slice(0, 8000);
          nextRun = {
            ...nextRun,
            modelDiagnostics: upsertDiagnostic(
              nextRun.modelDiagnostics ?? [],
              action.event.payload.modelCallId,
              {
                phase: 'DRAFT_STREAMING',
                attempt: action.event.payload.attempt,
                status: 'RUNNING',
              }
            ),
            stageLabel: '正在生成答案草稿',
            modelActivity: undefined,
            draftPreview: {
              modelCallId: action.event.payload.modelCallId,
              attempt: action.event.payload.attempt,
              text,
            },
          };
          break;
        }
        case 'model.completed': {
          nextRun = {
            ...nextRun,
            modelDiagnostics: projectModelEvent(nextRun.modelDiagnostics ?? [], action.event),
            stageLabel: '模型输出已通过结构化校验',
            modelActivity: undefined,
          };
          break;
        }
        case 'model.failed': {
          nextRun = {
            ...nextRun,
            modelDiagnostics: projectModelEvent(nextRun.modelDiagnostics ?? [], action.event),
            stageLabel: action.event.payload.willFallback
              ? '模型调用失败，正在切换'
              : '模型调用失败',
            errorCode: action.event.payload.error.code,
            errorMessage: action.event.payload.error.message,
            retryable: action.event.payload.error.retryable,
            modelActivity: undefined,
            draftPreview: action.event.payload.willFallback ? undefined : nextRun.draftPreview,
          };
          break;
        }
        case 'model.delta': {
          nextRun = { ...nextRun, modelActivity: undefined, draftPreview: undefined };
          const messageId = action.event.messageId ?? nextRun.assistantMessageId;
          const message = messages.byId[messageId];
          if (message) {
            messages = {
              ...messages,
              byId: {
                ...messages.byId,
                [messageId]: {
                  ...message,
                  status: 'STREAMING',
                  contentText: `${message.contentText ?? ''}${action.event.payload.delta}`,
                },
              },
            };
          }
          break;
        }
        case 'agent.completed': {
          const previousMessageId = nextRun.assistantMessageId;
          const finalMessageId = action.event.payload.finalMessageId;
          const previousMessage = messages.byId[previousMessageId];
          if (previousMessage && previousMessageId !== finalMessageId) {
            messages = replaceMessageIdentity(
              { ...state, messages },
              run.conversationId,
              previousMessageId,
              { ...previousMessage, messageId: finalMessageId }
            );
          }
          nextRun = {
            ...nextRun,
            assistantMessageId: finalMessageId,
            status: 'COMPLETED',
            canCancel: false,
            cancelRequested: false,
            needsFinalSnapshot: true,
            finalSnapshotError: null,
            connectionState: 'COMPLETED',
            stageLabel: '研究完成',
            modelActivity: undefined,
            draftPreview: undefined,
          };
          break;
        }
        case 'agent.failed':
          nextRun = {
            ...nextRun,
            status: 'FAILED',
            canCancel: false,
            cancelRequested: false,
            needsFinalSnapshot: true,
            finalSnapshotError: null,
            connectionState: 'COMPLETED',
            stageLabel: '研究失败',
            errorCode: action.event.payload.error.code,
            errorMessage: action.event.payload.error.message,
            retryable: action.event.payload.retryable,
            modelActivity: undefined,
            draftPreview: undefined,
          };
          break;
        case 'agent.cancelled':
          nextRun = {
            ...nextRun,
            status: 'CANCELLED',
            canCancel: false,
            cancelRequested: false,
            needsFinalSnapshot: true,
            finalSnapshotError: null,
            connectionState: 'COMPLETED',
            stageLabel: '已停止',
            modelActivity: undefined,
            draftPreview: undefined,
          };
          break;
        default:
          break;
      }

      if (nextRun.cancelRequested && !TERMINAL_RUN_STATUSES.has(nextRun.status)) {
        nextRun.stageLabel = '正在停止';
        if (run.status === 'CANCEL_REQUESTED') {
          nextRun.status = run.status;
          nextRun.canCancel = false;
        }
      }
      if (TERMINAL_RUN_STATUSES.has(nextRun.status)) {
        messages = updateRunMessage(messages, nextRun, {
          status: messageStatusForRun(nextRun.status),
          completedAt: action.event.occurredAt,
        });
      }
      const active = clearFinishedRun(state.runs.activeRunIdByConversation, nextRun);
      return {
        ...state,
        messages,
        runs: {
          byId: { ...state.runs.byId, [nextRun.runId]: nextRun },
          activeRunIdByConversation: active,
        },
      };
    }

    case 'RUN_FINAL_SNAPSHOT_FAILED': {
      const run = state.runs.byId[action.runId];
      if (!run || !run.needsFinalSnapshot || !TERMINAL_RUN_STATUSES.has(run.status)) return state;
      return {
        ...state,
        runs: {
          ...state.runs,
          byId: {
            ...state.runs.byId,
            [run.runId]: { ...run, finalSnapshotError: action.error },
          },
        },
      };
    }

    case 'RUN_CANCEL_REQUESTED': {
      const run = state.runs.byId[action.runId];
      if (!run || TERMINAL_RUN_STATUSES.has(run.status)) return state;
      return {
        ...state,
        runs: {
          ...state.runs,
          byId: {
            ...state.runs.byId,
            [run.runId]: {
              ...run,
              cancelRequested: true,
              stageLabel: '正在停止',
            },
          },
        },
      };
    }

    case 'RUN_CANCEL_FINISHED': {
      const run = state.runs.byId[action.runId];
      if (
        !run?.cancelRequested ||
        run.status === 'CANCEL_REQUESTED' ||
        isTerminalRunStatus(run.status)
      )
        return state;
      return {
        ...state,
        runs: {
          ...state.runs,
          byId: {
            ...state.runs.byId,
            [run.runId]: {
              ...run,
              cancelRequested: false,
              stageLabel: run.currentStep?.stepKey ?? '正在研究',
            },
          },
        },
      };
    }

    case 'RUN_CANCEL_RESOLVED': {
      const run = state.runs.byId[action.runId];
      if (!run || action.statusVersion < run.statusVersion) return state;
      if (TERMINAL_RUN_STATUSES.has(run.status) && !TERMINAL_RUN_STATUSES.has(action.status)) {
        return state;
      }
      const terminal = TERMINAL_RUN_STATUSES.has(action.status);
      const nextRun: AgentRunProjection = {
        ...run,
        status: action.status,
        statusVersion: action.statusVersion,
        canCancel: action.status === 'QUEUED' || action.status === 'RUNNING',
        cancelRequested: action.status === 'CANCEL_REQUESTED',
        needsFinalSnapshot: terminal ? true : run.needsFinalSnapshot,
        finalSnapshotError: terminal ? null : run.finalSnapshotError,
        stageLabel:
          action.status === 'CANCEL_REQUESTED'
            ? '正在停止'
            : terminal
              ? '研究结束'
              : (run.currentStep?.stepKey ?? '正在研究'),
      };
      return {
        ...state,
        messages: updateRunMessage(state.messages, nextRun, {
          status: messageStatusForRun(nextRun.status),
        }),
        runs: {
          activeRunIdByConversation: clearFinishedRun(
            state.runs.activeRunIdByConversation,
            nextRun
          ),
          byId: { ...state.runs.byId, [run.runId]: nextRun },
        },
      };
    }

    case 'CONVERSATION_INVALIDATED':
      return state.staleConversationIds.includes(action.conversationId)
        ? state
        : {
            ...state,
            staleConversationIds: [...state.staleConversationIds, action.conversationId],
          };

    case 'AGENT_STATE_RESET':
      return createInitialAgentState();

    default:
      return state;
  }
}
