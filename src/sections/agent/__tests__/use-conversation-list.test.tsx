import type { PropsWithChildren } from 'react';

import { act, waitFor, renderHook } from '@testing-library/react';

import { agentApi } from 'src/api/agent';
import { ApiError } from 'src/api/client';

import { AgentProvider } from '../state/agent-provider';
import { useConversationList } from '../hooks/use-conversation-list';

function wrapper({ children }: PropsWithChildren) {
  return <AgentProvider>{children}</AgentProvider>;
}

describe('useConversationList', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('追加会话失败后重试原游标，不退回第一页', async () => {
    const load = vi
      .spyOn(agentApi, 'listConversations')
      .mockResolvedValueOnce({ items: [], nextCursor: 'second-page' })
      .mockRejectedValueOnce(new Error('连接中断'))
      .mockResolvedValueOnce({ items: [], nextCursor: null });
    const { result } = renderHook(() => useConversationList(), { wrapper });
    await waitFor(() => expect(result.current.hasMore).toBe(true));
    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.status).toBe('error');
    await act(async () => {
      await result.current.retry();
    });
    expect(load.mock.calls.map(([body]) => body.cursor)).toEqual([
      null,
      'second-page',
      'second-page',
    ]);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('把后端内部异常收敛为用户可读文案，重试后可恢复', async () => {
    const internalError = [
      'Invalid `this.prisma.aiConversation.findMany()` invocation',
      '/app/src/apps/agent/conversation/agent-conversation.repository.ts:71',
      "Value 'AUTO' not found in enum 'AiModelPolicy'",
    ].join('\n');
    vi.spyOn(agentApi, 'listConversations')
      .mockRejectedValueOnce(new ApiError(internalError, { status: 500 }))
      .mockResolvedValueOnce({ items: [], nextCursor: null });

    const conversationList = renderHook(() => useConversationList(), { wrapper });

    await waitFor(() => expect(conversationList.result.current.status).toBe('error'));
    expect(conversationList.result.current.error).toBe('会话列表暂时无法加载，请稍后重试');
    expect(conversationList.result.current.error).not.toContain('prisma');
    expect(conversationList.result.current.error).not.toContain('/app/src');

    await act(async () => {
      await conversationList.result.current.refresh();
    });

    expect(conversationList.result.current.status).toBe('ready');
    expect(conversationList.result.current.error).toBeNull();
  });
});
