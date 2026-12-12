import type { ChatMessage, ChatConversation, ChatMessageStatus } from '@mui/x-chat/headless';

import type { AgentMessageEntity, AgentConversationEntity } from '../../state/agent-state.types';

type ConversationProjectionOptions = {
  activeConversationIds?: ReadonlySet<string>;
  staleConversationIds?: ReadonlySet<string>;
  messageCountByConversation?: Readonly<Record<string, number>>;
};

function toChatMessageStatus(message: AgentMessageEntity): ChatMessageStatus {
  if (message.deliveryStatus === 'UNSENT' || message.status === 'FAILED') return 'error';
  if (message.deliveryStatus === 'SENDING') return 'sending';
  if (message.status === 'PENDING') return 'pending';
  if (message.status === 'STREAMING') return 'streaming';
  if (message.status === 'CANCELLED') return 'cancelled';
  return 'sent';
}

export function toChatConversations(
  conversations: AgentConversationEntity[],
  options: ConversationProjectionOptions = {}
): ChatConversation[] {
  const {
    activeConversationIds = new Set(),
    staleConversationIds = new Set(),
    messageCountByConversation = {},
  } = options;

  return conversations.map((conversation) => {
    const stateLabel = activeConversationIds.has(conversation.conversationId)
      ? '后台运行中'
      : staleConversationIds.has(conversation.conversationId)
        ? '有新状态'
        : null;
    const messageCount = Math.max(
      conversation.messageCount,
      messageCountByConversation[conversation.conversationId] ?? 0
    );
    const messageLabel = `${messageCount} 条消息`;

    return {
      id: conversation.conversationId,
      title: conversation.title,
      subtitle: stateLabel ? `${stateLabel} · ${messageLabel}` : messageLabel,
      lastMessageAt: conversation.lastMessageAt,
    };
  });
}

// 消息实体由 reducer 不可变更新，未变化的历史记录沿用同一 Chat 投影。
const projections = new WeakMap<AgentMessageEntity, ChatMessage>();
export function toChatMessages(messages: AgentMessageEntity[]): ChatMessage[] {
  return messages.map((message) => {
    const cached = projections.get(message);
    if (cached) return cached;
    const projected: ChatMessage = {
      id: message.messageId,
      conversationId: message.conversationId,
      role:
        message.role === 'USER' ? 'user' : message.role === 'ASSISTANT' ? 'assistant' : 'system',
      parts: [{ type: 'text', text: message.contentText ?? '' }],
      createdAt: message.createdAt,
      updatedAt: message.completedAt ?? undefined,
      status: toChatMessageStatus(message),
    };
    projections.set(message, projected);
    return projected;
  });
}
