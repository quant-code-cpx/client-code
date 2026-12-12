import type { ReactNode } from 'react';

import { act, renderHook } from '@testing-library/react';

import { clearAgentDrafts } from 'src/utils/agent-draft-storage';

import { createAuthenticatedContext } from 'src/test/factories/auth-context';

import { AuthContext } from 'src/auth/context';

import { useComposerDraft } from '../hooks/use-composer-draft';

function authWrapper(userId: number) {
  const value = createAuthenticatedContext({
    userProfile: createAuthenticatedContext().userProfile
      ? { ...createAuthenticatedContext().userProfile!, id: userId }
      : null,
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
  };
}

describe('useComposerDraft', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('按用户与会话隔离，并在同一作用域恢复', () => {
    const first = renderHook(() => useComposerDraft('cm_1'), { wrapper: authWrapper(1) });
    act(() => first.result.current.setValue('用户一草稿'));
    first.unmount();

    const recovered = renderHook(() => useComposerDraft('cm_1'), { wrapper: authWrapper(1) });
    expect(recovered.result.current.value).toBe('用户一草稿');
    expect(recovered.result.current.recovered).toBe(true);
    recovered.unmount();

    const otherUser = renderHook(() => useComposerDraft('cm_1'), { wrapper: authWrapper(2) });
    expect(otherUser.result.current.value).toBe('');
    expect(otherUser.result.current.recovered).toBe(false);
  });

  it.each(['下一条', '已发送'])('慢回执保留重新编辑的草稿及其持久化内容 %s', (next) => {
    const draft = renderHook(() => useComposerDraft('cm_1'), { wrapper: authWrapper(1) });
    act(() => draft.result.current.setValue('已发送'));
    const acknowledge = draft.result.current.clear;
    act(() => draft.result.current.setValue('编辑中'));
    act(() => draft.result.current.setValue(next));
    act(() => acknowledge());
    expect(draft.result.current.value).toBe(next);
    expect(
      JSON.parse(window.sessionStorage.getItem('quant-agent:draft:v1:1:cm_1') ?? '{}').value
    ).toBe(next);
    act(() => draft.result.current.clear());
    expect(draft.result.current.value).toBe('');
    expect(window.sessionStorage.length).toBe(0);
  });

  it('切换会话后旧回执只删除原会话已提交版本', () => {
    const draft = renderHook(({ scope }) => useComposerDraft(scope), {
      initialProps: { scope: 'new' },
      wrapper: authWrapper(1),
    });
    act(() => draft.result.current.setValue('首条问题'));
    const acknowledge = draft.result.current.clear;
    draft.rerender({ scope: 'cm_b' });
    act(() => draft.result.current.setValue('新会话草稿'));
    act(() => acknowledge());
    expect(draft.result.current.value).toBe('新会话草稿');
    expect(window.sessionStorage.getItem('quant-agent:draft:v1:1:new')).toBeNull();
    act(() => draft.result.current.setValue((value) => value + '内容'));
    expect(draft.result.current.value).toBe('新会话草稿内容');
  });

  it('清理函数删除所有 Agent 草稿', () => {
    const draft = renderHook(() => useComposerDraft('new'), { wrapper: authWrapper(1) });
    act(() => draft.result.current.setValue('敏感研究草稿'));
    expect(window.sessionStorage.length).toBe(1);

    clearAgentDrafts();
    expect(window.sessionStorage.length).toBe(0);
  });

  it('同一组件切换会话时不把旧草稿写入新作用域', () => {
    const draft = renderHook(({ scope }) => useComposerDraft(scope), {
      initialProps: { scope: 'cm_a' },
      wrapper: authWrapper(1),
    });
    act(() => draft.result.current.setValue('会话 A 草稿'));
    window.sessionStorage.setItem(
      'quant-agent:draft:v1:1:cm_b',
      JSON.stringify({
        schemaVersion: 1,
        value: '会话 B 草稿',
        updatedAt: '2026-07-20T01:00:00.000Z',
      })
    );

    draft.rerender({ scope: 'cm_b' });

    expect(draft.result.current.value).toBe('会话 B 草稿');
    expect(
      JSON.parse(window.sessionStorage.getItem('quant-agent:draft:v1:1:cm_b') ?? '{}')
    ).toMatchObject({
      value: '会话 B 草稿',
    });
  });
});
