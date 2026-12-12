import type { AgentState, AgentMessageProjectionState } from './agent-state.types';

const EMPTY_IDS: string[] = [];

export function selectConversationList(state: Pick<AgentState, 'conversations'>) {
  return state.conversations.orderedIds
    .map((id) => state.conversations.byId[id])
    .filter((item) => item !== undefined);
}

export function selectCurrentConversation(state: AgentState) {
  return state.currentConversationId
    ? (state.conversations.byId[state.currentConversationId] ?? null)
    : null;
}

export function selectOrderedMessages(
  state: Pick<AgentState, 'messages'>,
  conversationId: string | null
) {
  if (!conversationId) return [];
  const ids = state.messages.orderedIdsByConversation[conversationId] ?? EMPTY_IDS;
  return ids.map((id) => state.messages.byId[id]).filter((item) => item !== undefined);
}

export function selectRun(state: AgentState, runId: string | null) {
  return runId ? (state.runs.byId[runId] ?? null) : null;
}

export function selectActiveRun(state: AgentState, conversationId: string | null) {
  if (!conversationId) return null;
  return selectRun(state, state.runs.activeRunIdByConversation[conversationId] ?? null);
}

export function selectConversationLoad(state: AgentState, conversationId: string | null) {
  if (!conversationId) return null;
  return state.loadsByConversation[conversationId] ?? null;
}

export function selectIsHistoricalBranchView(
  projection: AgentMessageProjectionState | null | undefined
) {
  if (!projection || projection.isActiveBranch || !projection.displayLeafMessageId) return false;
  const displayedGroup = projection.siblingGroups.find((group) =>
    group.versions.some((version) => version.messageId === projection.displayLeafMessageId)
  );
  const displayedVersion = displayedGroup?.versions.find(
    (version) => version.messageId === projection.displayLeafMessageId
  );

  if (displayedVersion?.status === 'COMPLETED') return true;
  if (displayedVersion?.status !== 'FAILED' && displayedVersion?.status !== 'CANCELLED')
    return false;

  return Boolean(
    displayedGroup?.activeMessageId &&
      displayedGroup.activeMessageId !== projection.displayLeafMessageId
  );
}
