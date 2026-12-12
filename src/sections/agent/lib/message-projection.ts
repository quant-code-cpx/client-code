import type {
  AgentMessageListSnapshot,
  AgentMessageProjectionState,
} from '../state/agent-state.types';

export function projectionFromSnapshot(
  result: AgentMessageListSnapshot,
  fallback?: { activeLeafMessageId?: string | null; branchVersion?: number }
): AgentMessageProjectionState {
  const snapshot = result as Partial<AgentMessageListSnapshot>;
  const activeLeafMessageId =
    snapshot.activeLeafMessageId === undefined
      ? (fallback?.activeLeafMessageId ?? null)
      : (snapshot.activeLeafMessageId ?? null);
  return {
    projection: snapshot.projection ?? 'ACTIVE_BRANCH',
    activeLeafMessageId,
    branchVersion: snapshot.branchVersion ?? fallback?.branchVersion ?? 0,
    displayLeafMessageId:
      snapshot.displayLeafMessageId === undefined
        ? activeLeafMessageId
        : (snapshot.displayLeafMessageId ?? null),
    lineageComplete: snapshot.lineageComplete ?? true,
    isActiveBranch: snapshot.isActiveBranch ?? true,
    displayBranchCompatible: snapshot.displayBranchCompatible ?? true,
    canAdoptDisplay: snapshot.canAdoptDisplay ?? false,
    siblingGroups: snapshot.siblingGroups ?? [],
  };
}
