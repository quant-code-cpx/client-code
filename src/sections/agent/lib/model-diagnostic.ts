import type { AgentRunEvent, AgentModelDiagnostic } from '../state/agent-state.types';

export function upsertDiagnostic(
  diagnostics: AgentModelDiagnostic[],
  modelCallId: string,
  patch: Partial<AgentModelDiagnostic>
): AgentModelDiagnostic[] {
  const index = diagnostics.findIndex((item) => item.modelCallId === modelCallId);
  const current =
    index >= 0
      ? diagnostics[index]
      : {
          modelCallId,
          provider: 'unknown',
          model: 'unknown',
          purpose: 'UNKNOWN',
          phase: 'STARTED' as const,
          attempt: 1,
          status: 'RUNNING' as const,
        };
  if (
    current.phase === patch.phase &&
    current.attempt === patch.attempt &&
    current.status === patch.status &&
    (patch.phase === 'REASONING' || patch.phase === 'DRAFT_STREAMING')
  )
    return diagnostics;
  const next = { ...current, ...patch } satisfies AgentModelDiagnostic;
  if (index < 0) return [...diagnostics, next];
  return diagnostics.map((item, itemIndex) => (itemIndex === index ? next : item));
}

export function projectModelEvent(
  diagnostics: AgentModelDiagnostic[],
  event: AgentRunEvent
): AgentModelDiagnostic[] {
  if (event.type === 'model.started')
    return upsertDiagnostic(diagnostics, event.payload.modelCallId, {
      ...event.payload,
      phase: 'STARTED',
      attempt: 1,
      status: 'RUNNING',
      error: undefined,
      willFallback: undefined,
    });
  if (event.type === 'model.trace') {
    const trace = event.payload;
    const patch: Partial<AgentModelDiagnostic> = {
      phase: trace.phase,
      attempt: trace.attempt,
      status: 'RUNNING',
    };
    if (trace.phase === 'REQUEST_DISPATCHED') {
      patch.messageCount = trace.messageCount;
      patch.estimatedInputTokens = trace.estimatedInputTokens;
      patch.maxOutputTokens = trace.maxOutputTokens;
      patch.contextWindow = trace.contextWindow;
      patch.inputTokenCountSource = trace.inputTokenCountSource;
      patch.inputTokenCountExact = trace.inputTokenCountExact;
      patch.inputTokenSafetyMarginTokens = trace.inputTokenSafetyMarginTokens;
      patch.runInputReservationTokens = trace.runInputReservationTokens;
      patch.runMaxCumulativeInputTokens = trace.runMaxCumulativeInputTokens;
      patch.runInputTokensUsedBeforeCall = trace.runInputTokensUsedBeforeCall;
      patch.runInputGuardrailSource = trace.runInputGuardrailSource;
    }
    if (trace.phase === 'FIRST_PROVIDER_CHUNK') patch.firstChunkType = trace.chunkType;
    if (trace.phase === 'PROVIDER_COMPLETED') patch.finishReason = trace.finishReason;

    return upsertDiagnostic(diagnostics, trace.modelCallId, patch);
  }
  if (event.type === 'model.completed')
    return upsertDiagnostic(diagnostics, event.payload.modelCallId, {
      ...event.payload,
      phase: 'COMPLETED',
      status: 'COMPLETED',
      error: undefined,
      willFallback: undefined,
    });
  if (event.type === 'model.failed')
    return upsertDiagnostic(diagnostics, event.payload.modelCallId, {
      ...event.payload,
      phase: 'FAILED',
      status: 'FAILED',
    });
  return diagnostics;
}
