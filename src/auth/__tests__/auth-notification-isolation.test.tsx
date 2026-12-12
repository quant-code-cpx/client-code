import type { PropsWithChildren } from 'react';

import { act, waitFor, renderHook } from '@testing-library/react';

import { useAuth, AuthProvider } from 'src/auth';
import {
  useSyncRuntime,
  useSyncNotification,
  useLastAgentRunUpdate,
  SyncNotificationProvider,
} from 'src/contexts/sync-notification-context';

const socket = vi.hoisted(() => ({ connect: vi.fn(), off: vi.fn(), on: vi.fn() }));
vi.mock('src/lib/socket', () => ({
  getSocket: () => socket,
  getSocketStatus: () => 'connected',
  onSocketStatusChange: () => vi.fn(),
  refreshSocketAuth: vi.fn(),
  destroySocket: vi.fn(),
}));
vi.mock('src/api/user-manage', () => ({ userManageApi: { getProfile: async () => ({ id: 1 }) } }));
vi.mock('src/api/auth', () => ({
  authApi: { refresh: async () => ({ accessToken: 'first' }), logout: async () => undefined },
}));
vi.mock('src/api/client', () => ({
  tokenStorage: { clear: vi.fn(), set: vi.fn() },
  setAuthCallbacks: vi.fn(),
}));

function wrapper({ children }: PropsWithChildren) {
  return (
    <AuthProvider>
      <SyncNotificationProvider realtimeEnabled>{children}</SyncNotificationProvider>
    </AuthProvider>
  );
}

describe('通知按登录身份隔离', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('保留同身份令牌轮换前的通知，跨标签换号、本地退出后清空快照并忽略原连接回调', async () => {
    let broadcast: (event: { data: { type: string; token: string } }) => void;
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        set onmessage(handler: typeof broadcast) {
          broadcast = handler;
        }
        postMessage() {}
        close() {}
      }
    );
    const { result } = renderHook(
      () => ({
        auth: useAuth(),
        messages: useSyncNotification().notifications,
        snapshot: useSyncRuntime(),
        run: useLastAgentRunUpdate(),
      }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.auth.isAuthenticated).toBe(true));
    const handler = (name: string) =>
      socket.on.mock.calls.filter(([event]) => event === name).at(-1)![1];
    const alert = handler('screener_subscription_alert');
    const started = handler('tushare_sync_started');
    const update = handler('agent_run_updated');
    const payload = {
      subscriptionId: 1,
      subscriptionName: '甲的订阅',
      tradeDate: '20261211',
      newEntryCodes: ['000001'],
      exitCodes: [],
      totalMatch: 12,
    };
    act(() => {
      alert(payload);
      started({ runId: '甲的同步', trigger: 'MANUAL', mode: 'FULL' });
      update({ runId: '甲的研究' });
    });
    await act(async () => broadcast({ data: { type: 'TOKEN_REFRESHED', token: 'rotated' } }));
    expect(result.current.messages).toContainEqual(
      expect.objectContaining({ isUnRead: true, title: expect.stringContaining('甲的订阅') })
    );
    expect(result.current.snapshot?.runId).toBe('甲的同步');
    expect(result.current.run?.runId).toBe('甲的研究');
    await act(async () => broadcast({ data: { type: 'SIGNED_IN', token: 'second' } }));
    expect(socket.off).toHaveBeenCalledWith('screener_subscription_alert', alert);
    act(() => {
      alert(payload);
      started({ runId: '已退出' });
      update({ runId: '已退出' });
    });
    expect(result.current).toMatchObject({ messages: [], snapshot: null, run: null });
    act(() => handler('screener_subscription_alert')({ ...payload, subscriptionName: '乙的订阅' }));
    expect(result.current.messages[0].title).toContain('乙的订阅');
    await act(async () => result.current.auth.signOut());
    expect(result.current.messages).toEqual([]);
    act(() => result.current.auth.signIn('third'));
    expect(result.current).toMatchObject({ messages: [], snapshot: null, run: null });
  });
});
