import { useRef, useMemo, useState, useEffect, useCallback } from 'react';

import { agentApi } from 'src/api/agent';
import { AgentClientError } from 'src/api/agent-error';

import { projectionFromSnapshot } from '../lib/message-projection';
import { nextAgentRequestGeneration } from '../lib/request-generation';
import { useAgentState, useAgentDispatch } from '../state/agent-provider';
import {
  selectOrderedMessages,
  selectConversationLoad,
  selectCurrentConversation,
} from '../state/agent-selectors';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function useConversation(conversationId: string | null) {
  const state = useAgentState();
  const dispatch = useAgentDispatch();
  const detailControllerRef = useRef<AbortController | null>(null);
  const messagesControllerRef = useRef<AbortController | null>(null);
  const historyControllerRef = useRef<AbortController | null>(null);
  const branchControllerRef = useRef<AbortController | null>(null);
  const [branchChanging, setBranchChanging] = useState(false);
  const [branchError, setBranchError] = useState<string | null>(null);
  const conversation = selectCurrentConversation(state);
  const messageStore = state.messages;
  const messages = useMemo(
    () => selectOrderedMessages({ messages: messageStore }, conversationId),
    [conversationId, messageStore]
  );
  const loadState = selectConversationLoad(state, conversationId);

  useEffect(() => {
    setBranchChanging(false);
    setBranchError(null);
  }, [conversationId]);

  const refreshDetail = useCallback(async () => {
    if (!conversationId) return;
    detailControllerRef.current?.abort();
    const controller = new AbortController();
    detailControllerRef.current = controller;
    const generation = nextAgentRequestGeneration();
    dispatch({ type: 'CONVERSATION_DETAIL_REQUESTED', conversationId, generation });
    try {
      const result = await agentApi.getConversation({ conversationId }, controller.signal);
      if (!controller.signal.aborted)
        dispatch({
          type: 'CONVERSATION_DETAIL_SUCCEEDED',
          conversationId,
          generation,
          conversation: result,
        });
    } catch (error) {
      if (!controller.signal.aborted)
        dispatch({
          type: 'CONVERSATION_DETAIL_FAILED',
          conversationId,
          generation,
          error: errorMessage(error, '会话加载失败'),
        });
    }
  }, [conversationId, dispatch]);

  const fetchMessages = useCallback(
    async (retryConflict: boolean) => {
      if (!conversationId) return;
      messagesControllerRef.current?.abort();
      historyControllerRef.current?.abort();
      const controller = new AbortController();
      messagesControllerRef.current = controller;
      const generation = nextAgentRequestGeneration();
      dispatch({ type: 'MESSAGES_REQUESTED', conversationId, generation });
      try {
        const result = await agentApi.listMessages(
          {
            conversationId,
            projection: 'ACTIVE_BRANCH',
            beforeMessageId: null,
            limit: 50,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        dispatch({
          type: 'MESSAGES_SUCCEEDED',
          conversationId,
          generation,
          items: result.items,
          nextBeforeMessageId: result.nextBeforeMessageId ?? null,
          projection: projectionFromSnapshot(result),
          mode: 'replace',
          discoverRuns: true,
          retryConflict,
        });
      } catch (error) {
        if (!controller.signal.aborted)
          dispatch({
            type: 'MESSAGES_FAILED',
            conversationId,
            generation,
            error: errorMessage(error, '消息加载失败'),
          });
      }
    },
    [conversationId, dispatch]
  );

  const refreshMessages = useCallback(() => fetchMessages(true), [fetchMessages]);
  const refresh = useCallback(async () => {
    await Promise.all([refreshDetail(), refreshMessages()]);
  }, [refreshDetail, refreshMessages]);

  // 跨越分支切换的首屏只自动重读一次，仍冲突时保留手动重试入口。
  useEffect(() => {
    if (loadState?.retryConflict) void fetchMessages(false);
  }, [fetchMessages, loadState?.retryConflict]);

  // 诊断回查只使用 reducer 已接收的消息，拒绝快照不会发起请求。
  const failedRuns = loadState?.failedRuns;
  useEffect(() => {
    if (!failedRuns?.length) return undefined;
    const controller = new AbortController();
    for (const { runId, assistantMessageId } of failedRuns) {
      void agentApi
        .getRunStatus({ runId }, controller.signal)
        .then((snapshot) => {
          if (controller.signal.aborted || snapshot.status !== 'FAILED') return;
          dispatch({ type: 'RUN_STATUS_RECEIVED', snapshot, assistantMessageId });
        })
        .catch(() => undefined);
    }
    return () => controller.abort();
  }, [dispatch, failedRuns]);

  const loadOlder = useCallback(async () => {
    if (!conversationId || !loadState?.nextBeforeMessageId) return;
    historyControllerRef.current?.abort();
    const controller = new AbortController();
    historyControllerRef.current = controller;
    const generation = nextAgentRequestGeneration();
    dispatch({ type: 'MESSAGES_REQUESTED', conversationId, generation, mode: 'prepend' });

    try {
      const result = await agentApi.listMessages(
        {
          conversationId,
          projection: 'ACTIVE_BRANCH',
          beforeMessageId: loadState.nextBeforeMessageId,
          displayMessageId: loadState.messageProjection?.displayLeafMessageId ?? null,
          limit: 50,
        },
        controller.signal
      );
      dispatch({
        type: 'MESSAGES_SUCCEEDED',
        conversationId,
        generation,
        items: result.items,
        nextBeforeMessageId: result.nextBeforeMessageId ?? null,
        projection: projectionFromSnapshot(result),
        mode: 'prepend',
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof AgentClientError && error.code === 6051) {
        dispatch({ type: 'MESSAGE_CURSOR_INVALIDATED', conversationId, generation });
        await refresh();
        return;
      }
      dispatch({
        type: 'MESSAGES_FAILED',
        conversationId,
        generation,
        mode: 'prepend',
        error: errorMessage(error, '更早消息加载失败'),
      });
    }
  }, [
    conversationId,
    dispatch,
    loadState?.messageProjection,
    loadState?.nextBeforeMessageId,
    refresh,
  ]);

  const viewBranch = useCallback(
    async (displayMessageId: string | null) => {
      if (!conversationId) return false;
      branchControllerRef.current?.abort();
      const controller = new AbortController();
      branchControllerRef.current = controller;
      const generation = nextAgentRequestGeneration();
      setBranchChanging(true);
      setBranchError(null);
      dispatch({ type: 'MESSAGES_REQUESTED', conversationId, generation });
      try {
        const result = await agentApi.listMessages(
          {
            conversationId,
            projection: 'ACTIVE_BRANCH',
            beforeMessageId: null,
            displayMessageId,
            limit: 50,
          },
          controller.signal
        );
        dispatch({
          type: 'MESSAGES_SUCCEEDED',
          conversationId,
          generation,
          items: result.items,
          nextBeforeMessageId: result.nextBeforeMessageId ?? null,
          projection: projectionFromSnapshot(result),
          mode: 'replace',
          authoritative: true,
        });
        return true;
      } catch (error) {
        if (controller.signal.aborted) return false;
        const message = errorMessage(error, '分支版本加载失败');
        setBranchError(message);
        dispatch({ type: 'MESSAGES_FAILED', conversationId, generation, error: message });
        return false;
      } finally {
        if (branchControllerRef.current === controller) branchControllerRef.current = null;
        if (!controller.signal.aborted) setBranchChanging(false);
      }
    },
    [conversationId, dispatch]
  );

  const returnToActiveBranch = useCallback(
    () => viewBranch(loadState?.messageProjection?.activeLeafMessageId ?? null),
    [loadState?.messageProjection?.activeLeafMessageId, viewBranch]
  );

  const adoptDisplayedBranch = useCallback(async () => {
    const projection = loadState?.messageProjection;
    const messageId = projection?.displayLeafMessageId;
    if (
      !conversationId ||
      !projection ||
      !messageId ||
      !projection.canAdoptDisplay ||
      projection.isActiveBranch
    ) {
      return false;
    }
    setBranchChanging(true);
    setBranchError(null);
    try {
      const adopted = await agentApi.adoptConversationBranch({
        conversationId,
        messageId,
        expectedBranchVersion: projection.branchVersion,
      });
      const loaded = await viewBranch(adopted.activeLeafMessageId);
      if (!loaded) return false;
      const generation = nextAgentRequestGeneration();
      dispatch({ type: 'CONVERSATION_DETAIL_REQUESTED', conversationId, generation });
      const detail = await agentApi.getConversation({ conversationId });
      dispatch({
        type: 'CONVERSATION_DETAIL_SUCCEEDED',
        conversationId,
        generation,
        conversation: detail,
      });
      return true;
    } catch (error) {
      const message = errorMessage(error, '分支采纳失败；会话可能已在其他页面变更');
      setBranchError(message);
      await refresh();
      return false;
    } finally {
      setBranchChanging(false);
    }
  }, [conversationId, dispatch, loadState?.messageProjection, refresh, viewBranch]);

  useEffect(() => {
    if (conversationId) void refresh();
    return () => {
      detailControllerRef.current?.abort();
      messagesControllerRef.current?.abort();
      historyControllerRef.current?.abort();
      branchControllerRef.current?.abort();
    };
  }, [conversationId, refresh]);

  return {
    conversation,
    messages,
    loadState,
    refresh,
    refreshDetail,
    refreshMessages,
    loadOlder,
    hasOlder: Boolean(loadState?.nextBeforeMessageId),
    branchProjection: loadState?.messageProjection ?? null,
    branchChanging,
    branchError,
    viewBranch,
    returnToActiveBranch,
    adoptDisplayedBranch,
  };
}
