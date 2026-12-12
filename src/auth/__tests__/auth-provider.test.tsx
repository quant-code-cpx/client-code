import type { ReactNode } from 'react';

import { StrictMode } from 'react';
import { act, render, screen, waitFor, renderHook } from '@testing-library/react';

import {
  readResearchNoteDraft,
  writeResearchNoteDraft,
} from 'src/utils/research-note-draft-storage';

import { useAuth } from 'src/auth';

import { AuthProvider } from '../provider';

// Mock the API layer so the provider can be tested in isolation.
vi.mock('src/api/client', () => {
  const mockTokenStorage = {
    get: vi.fn(() => null as string | null),
    set: vi.fn(),
    clear: vi.fn(),
  };
  return {
    tokenStorage: mockTokenStorage,
    setAuthCallbacks: vi.fn(),
  };
});
vi.mock('src/api/auth', () => ({
  authApi: {
    refresh: vi.fn(),
    logout: vi.fn(),
  },
}));
vi.mock('src/api/user-manage', () => ({
  userManageApi: {
    getProfile: vi.fn(),
  },
}));

const { mockDestroySocket, mockRefreshSocketAuth } = vi.hoisted(() => ({
  mockDestroySocket: vi.fn(),
  mockRefreshSocketAuth: vi.fn(),
}));

vi.mock('src/lib/socket', () => ({
  destroySocket: mockDestroySocket,
  refreshSocketAuth: mockRefreshSocketAuth,
}));

import type { UserProfile } from 'src/api/user-manage';

// Lazy imports AFTER vi.mock so Vitest can apply hoisting.
import { authApi } from 'src/api/auth';
import { userManageApi } from 'src/api/user-manage';
import { tokenStorage, setAuthCallbacks } from 'src/api/client';

// ----------------------------------------------------------------------

const mockProfile: UserProfile = {
  id: 1,
  account: 'testuser',
  nickname: 'Test User',
  email: 'test@example.com',
  wechat: null,
  role: 'USER',
  status: 'ACTIVE',
  backtestQuota: 10,
  watchlistLimit: 5,
  createdAt: '2024-01-01',
};

// A consumer component that exposes the auth context to assertions.
function AuthConsumer() {
  const { isAuthenticated, isLoading, role, userProfile, mustChangePassword } = useAuth();
  return (
    <div>
      {mustChangePassword && <div>需要改密</div>}
      <span data-testid="loading">{String(isLoading)}</span>
      <span data-testid="authenticated">{String(isAuthenticated)}</span>
      <span data-testid="role">{role ?? 'none'}</span>
      <span data-testid="profile">{userProfile?.account ?? 'none'}</span>
    </div>
  );
}

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

// ----------------------------------------------------------------------

beforeEach(() => {
  mockDestroySocket.mockReset();
  mockRefreshSocketAuth.mockReset();
});

describe('AuthProvider — initialization', () => {
  beforeEach(() => {
    vi.mocked(authApi.refresh).mockReset();
    vi.mocked(authApi.logout).mockReset();
    vi.mocked(userManageApi.getProfile).mockReset();
    vi.mocked(tokenStorage.get).mockReturnValue(null);
    vi.mocked(tokenStorage.set).mockReset();
    vi.mocked(tokenStorage.clear).mockReset();
  });

  it('shows loading state before refresh resolves', () => {
    // Never resolves during this test
    vi.mocked(authApi.refresh).mockReturnValue(new Promise(() => {}));
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);

    render(<AuthConsumer />, { wrapper });

    expect(screen.getByTestId('loading').textContent).toBe('true');
    expect(screen.getByTestId('authenticated').textContent).toBe('false');
  });

  it('AUTH_SUCCESS: refresh success → sets token, loads profile, marks authenticated', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'fresh-token' });
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);

    render(<AuthConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    expect(screen.getByTestId('authenticated').textContent).toBe('true');
    expect(screen.getByTestId('profile').textContent).toBe('testuser');
    expect(vi.mocked(tokenStorage.set)).toHaveBeenCalledWith('fresh-token');
    expect(vi.mocked(tokenStorage.set).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(userManageApi.getProfile).mock.invocationCallOrder[0]
    );
    expect(mockRefreshSocketAuth).toHaveBeenCalledTimes(1);
  });

  it('[REG] React StrictMode 初始化只恢复一次会话', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'strict-token' });
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);

    render(
      <StrictMode>
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      </StrictMode>
    );

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('true');
    });

    expect(vi.mocked(authApi.refresh)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(userManageApi.getProfile)).toHaveBeenCalledTimes(1);
    expect(mockRefreshSocketAuth).toHaveBeenCalledTimes(1);
  });

  it('AUTH_SUCCESS with null profile: refresh success but getProfile fails → still authenticated', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'fresh-token' });
    vi.mocked(userManageApi.getProfile).mockRejectedValue(new Error('network error'));

    render(<AuthConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    // App should still be authenticated even when getProfile fails — profile is null
    expect(screen.getByTestId('authenticated').textContent).toBe('true');
    expect(screen.getByTestId('profile').textContent).toBe('none');
  });

  it('初始密码恢复会话时不会发送必然失败的资料请求', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({
      accessToken: 'initial',
      mustChangePassword: true,
    });
    render(<AuthConsumer />, { wrapper });
    expect(await screen.findByText('需要改密')).toBeInTheDocument();
    expect(userManageApi.getProfile).not.toHaveBeenCalled();
  });

  it('网络故障不会删除未同步的研究笔记', async () => {
    writeResearchNoteDraft(7, 12, {
      title: '草稿',
      content: '未同步',
      tags: [],
      isPinned: false,
      tsCode: null,
    });
    vi.mocked(authApi.refresh).mockRejectedValue(new TypeError('Network failure'));
    render(<AuthConsumer />, { wrapper });
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));
    expect(readResearchNoteDraft(7, 12)?.content).toBe('未同步');
  });

  it('AUTH_FAILURE: refresh failure → clears token and marks unauthenticated', async () => {
    vi.mocked(authApi.refresh).mockRejectedValue(new Error('refresh expired'));

    render(<AuthConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    expect(screen.getByTestId('authenticated').textContent).toBe('false');
    expect(vi.mocked(tokenStorage.clear)).toHaveBeenCalled();
    expect(mockDestroySocket).toHaveBeenCalledTimes(1);
  });

  it('启动时资料查询触发令牌轮换，保留最新凭据和成功返回的资料', async () => {
    let resolve!: (value: UserProfile) => void;
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'before' });
    vi.mocked(userManageApi.getProfile).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      })
    );
    render(<AuthConsumer />, { wrapper });
    await waitFor(() => expect(userManageApi.getProfile).toHaveBeenCalledOnce());
    const callbacks = vi.mocked(setAuthCallbacks).mock.calls.at(-1)?.[0];
    await act(async () => {
      callbacks?.onTokenRefreshed?.('rotated');
      resolve({ ...mockProfile, role: 'ADMIN' });
    });
    expect(screen.getByTestId('role')).toHaveTextContent('ADMIN');
    expect(vi.mocked(tokenStorage.set)).toHaveBeenLastCalledWith('rotated');
  });

  it('主动加载资料时轮换令牌不丢结果，换账号后忽略旧资料', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'initial' });
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);
    const { result } = renderHook(useAuth, { wrapper });
    await waitFor(() => expect(result.current.userProfile).toEqual(mockProfile));
    const callbacks = vi.mocked(setAuthCallbacks).mock.calls.at(-1)?.[0];
    const pending = () => {
      let resolve!: (value: UserProfile) => void;
      vi.mocked(userManageApi.getProfile).mockReturnValueOnce(
        new Promise((done) => {
          resolve = done;
        })
      );
      const request = result.current.loadProfile();
      return async (value: UserProfile) => {
        resolve(value);
        await request;
      };
    };
    const previous = pending();
    const latest = pending();
    await act(async () => {
      callbacks?.onTokenRefreshed?.('rotated');
      await latest({ ...mockProfile, role: 'ADMIN' });
      await previous(mockProfile);
    });
    expect(result.current.role).toBe('ADMIN');
    const firstAccount = pending();
    await act(async () => {
      result.current.signIn('new-account');
      await firstAccount(mockProfile);
    });
    expect(result.current.userProfile).toBeNull();
  });

  it('API client 刷新 token 时重连 WebSocket', () => {
    vi.mocked(authApi.refresh).mockReturnValue(new Promise(() => {}));

    render(<AuthConsumer />, { wrapper });

    const callbacks = vi.mocked(setAuthCallbacks).mock.calls.at(-1)?.[0];
    act(() => callbacks?.onTokenRefreshed?.('refreshed-by-api'));

    expect(mockRefreshSocketAuth).toHaveBeenCalledTimes(1);
  });
});

// ----------------------------------------------------------------------

describe('AuthProvider — signIn / signOut', () => {
  beforeEach(() => {
    vi.mocked(authApi.refresh).mockReset();
    vi.mocked(authApi.logout).mockReset();
    vi.mocked(userManageApi.getProfile).mockReset();
    vi.mocked(tokenStorage.get).mockReturnValue(null);
    vi.mocked(tokenStorage.set).mockReset();
    vi.mocked(tokenStorage.clear).mockReset();
  });

  function SignInConsumer() {
    const { isAuthenticated, signIn, signOut } = useAuth();
    return (
      <div>
        <span data-testid="authenticated">{String(isAuthenticated)}</span>
        <button type="button" onClick={() => signIn('manual-token')}>
          sign in
        </button>
        <button type="button" onClick={() => signOut()}>
          sign out
        </button>
      </div>
    );
  }

  it('signIn stores token in tokenStorage and marks authenticated', async () => {
    // Refresh fails so we start unauthenticated
    vi.mocked(authApi.refresh).mockRejectedValue(new Error('no cookie'));

    render(<SignInConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('false');
    });

    await act(async () => {
      screen.getByText('sign in').click();
    });

    expect(vi.mocked(tokenStorage.set)).toHaveBeenCalledWith('manual-token');
    expect(mockRefreshSocketAuth).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('authenticated').textContent).toBe('true');
  });

  it('[RACE] a late startup refresh cannot overwrite an explicit sign-in', async () => {
    let resolveRefresh: ((value: { accessToken: string }) => void) | undefined;
    vi.mocked(authApi.refresh).mockReturnValue(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      })
    );
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);

    render(<SignInConsumer />, { wrapper });

    act(() => {
      screen.getByText('sign in').click();
    });
    await act(async () => {
      resolveRefresh?.({ accessToken: 'stale-startup-token' });
    });

    expect(vi.mocked(tokenStorage.set)).toHaveBeenCalledWith('manual-token');
    expect(vi.mocked(tokenStorage.set)).not.toHaveBeenCalledWith('stale-startup-token');
    expect(screen.getByTestId('authenticated').textContent).toBe('true');
  });

  it('[RACE] a late startup refresh cannot restore a signed-out session', async () => {
    let resolveRefresh: ((value: { accessToken: string }) => void) | undefined;
    vi.mocked(authApi.refresh).mockReturnValue(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      })
    );
    vi.mocked(authApi.logout).mockResolvedValue(undefined);
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);

    render(<SignInConsumer />, { wrapper });

    await act(async () => {
      screen.getByText('sign out').click();
    });
    await act(async () => {
      resolveRefresh?.({ accessToken: 'stale-startup-token' });
    });

    expect(vi.mocked(tokenStorage.set)).not.toHaveBeenCalledWith('stale-startup-token');
    expect(screen.getByTestId('authenticated').textContent).toBe('false');
  });

  it('signOut calls authApi.logout, clears tokenStorage, and marks unauthenticated', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'fresh-token' });
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);
    vi.mocked(authApi.logout).mockResolvedValue(undefined);

    render(<SignInConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('true');
    });

    await act(async () => {
      screen.getByText('sign out').click();
    });

    expect(vi.mocked(authApi.logout)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(authApi.logout).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(tokenStorage.clear).mock.invocationCallOrder[0]
    );
    expect(vi.mocked(tokenStorage.clear)).toHaveBeenCalled();
    expect(mockDestroySocket).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('authenticated').textContent).toBe('false');
  });

  it('signOut clears state even when authApi.logout throws', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'fresh-token' });
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);
    vi.mocked(authApi.logout).mockRejectedValue(new Error('network error'));

    render(<SignInConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('true');
    });

    await act(async () => {
      screen.getByText('sign out').click();
    });

    // State should be cleared even on logout API failure
    expect(vi.mocked(tokenStorage.clear)).toHaveBeenCalled();
    expect(mockDestroySocket).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('authenticated').textContent).toBe('false');
  });

  it('signOut clears local state and note drafts before a stalled logout request completes', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'fresh-token' });
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);
    vi.mocked(authApi.logout).mockReturnValue(new Promise(() => {}));
    writeResearchNoteDraft(mockProfile.id, 12, {
      title: 'private draft',
      content: 'private content',
      tsCode: null,
      tags: [],
      isPinned: false,
    });

    render(<SignInConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('true');
    });
    act(() => {
      screen.getByText('sign out').click();
    });

    expect(vi.mocked(tokenStorage.clear)).toHaveBeenCalled();
    expect(screen.getByTestId('authenticated').textContent).toBe('false');
    expect(readResearchNoteDraft(mockProfile.id, 12)).toBeNull();
  });
});

// ----------------------------------------------------------------------

describe('AuthProvider — BroadcastChannel cross-tab sync', () => {
  type MessageHandler = (event: MessageEvent) => void;
  type MockBroadcastChannel = {
    onmessage: MessageHandler | null;
    postMessage: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
  };

  let mockChannel: MockBroadcastChannel;

  beforeEach(() => {
    vi.mocked(authApi.refresh).mockReset();
    vi.mocked(authApi.logout).mockReset();
    vi.mocked(userManageApi.getProfile).mockReset();
    vi.mocked(tokenStorage.get).mockReturnValue(null);
    vi.mocked(tokenStorage.set).mockReset();
    vi.mocked(tokenStorage.clear).mockReset();
    vi.mocked(setAuthCallbacks).mockReset();
    mockChannel = {
      onmessage: null,
      postMessage: vi.fn(),
      close: vi.fn(),
    };
    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(() => mockChannel)
    );

    vi.mocked(authApi.refresh).mockRejectedValue(new Error('no cookie'));
    vi.mocked(authApi.logout).mockResolvedValue(undefined);
    vi.mocked(userManageApi.getProfile).mockRejectedValue(new Error('profile unavailable'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('跨标签切换用户时切断旧会话，并在需要改密时跳过资料请求', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'previous' });
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);
    render(<AuthConsumer />, { wrapper });
    await waitFor(() => expect(screen.getByTestId('profile')).toHaveTextContent('testuser'));
    await act(async () => {
      mockChannel.onmessage?.({
        data: { type: 'SIGNED_IN', token: 'new-account', mustChangePassword: true },
      } as MessageEvent);
    });
    expect(tokenStorage.clear).toHaveBeenCalledTimes(1);
    expect(tokenStorage.set).toHaveBeenLastCalledWith('new-account');
    expect(screen.getByText('需要改密')).toBeInTheDocument();
    expect(screen.getByTestId('profile')).toHaveTextContent('none');
    expect(userManageApi.getProfile).toHaveBeenCalledTimes(1);
    expect(mockDestroySocket).toHaveBeenCalledTimes(1);
  });

  it('其他标签页轮换同一身份令牌时，保留本标签正在加载的最新资料', async () => {
    let done!: (value: UserProfile) => void;
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'initial' });
    vi.mocked(userManageApi.getProfile).mockReturnValueOnce(
      new Promise((resolve) => {
        done = resolve;
      })
    );
    render(<AuthConsumer />, { wrapper });
    await waitFor(() => expect(userManageApi.getProfile).toHaveBeenCalledTimes(1));
    await act(async () => {
      mockChannel.onmessage?.({
        data: { type: 'TOKEN_REFRESHED', token: 'rotated' },
      } as MessageEvent);
      done(mockProfile);
    });
    expect(userManageApi.getProfile).toHaveBeenCalledTimes(1);
    expect(tokenStorage.set).toHaveBeenLastCalledWith('rotated');
    expect(screen.getByTestId('profile')).toHaveTextContent('testuser');
  });

  it('updates token when another tab broadcasts TOKEN_REFRESHED', async () => {
    render(<AuthConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    // Simulate another tab broadcasting a token refresh
    await act(async () => {
      mockChannel.onmessage?.({
        data: { type: 'TOKEN_REFRESHED', token: 'cross-tab-token' },
      } as MessageEvent);
    });

    expect(vi.mocked(tokenStorage.set)).toHaveBeenCalledWith('cross-tab-token');
    expect(mockRefreshSocketAuth).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('authenticated').textContent).toBe('true');
  });

  it('[RACE] startup refresh failure yields to a token refreshed by another tab', async () => {
    let rejectRefresh: ((reason?: unknown) => void) | undefined;
    vi.mocked(authApi.refresh).mockReturnValue(
      new Promise((_, reject) => {
        rejectRefresh = reject;
      })
    );
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);

    render(<AuthConsumer />, { wrapper });

    await act(async () => {
      mockChannel.onmessage?.({
        data: { type: 'TOKEN_REFRESHED', token: 'winner-tab-token' },
      } as MessageEvent);
      rejectRefresh?.(new Error('stale refresh token'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('profile').textContent).toBe('testuser');
    });

    expect(screen.getByTestId('authenticated').textContent).toBe('true');
    expect(vi.mocked(tokenStorage.clear)).not.toHaveBeenCalled();
  });

  it('broadcasts a token restored successfully during startup', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'startup-token' });
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);

    render(<AuthConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('true');
    });

    expect(mockChannel.postMessage).toHaveBeenCalledWith({
      type: 'TOKEN_REFRESHED',
      token: 'startup-token',
    });
  });

  it('does not broadcast SIGNED_OUT when only this tab becomes unauthorized', async () => {
    render(<AuthConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    const callbacks = vi.mocked(setAuthCallbacks).mock.calls.at(-1)?.[0];
    act(() => callbacks?.onUnauthorized?.());

    expect(mockChannel.postMessage).not.toHaveBeenCalledWith({ type: 'SIGNED_OUT' });
  });

  it('clears auth state when another tab broadcasts SIGNED_OUT', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'fresh-token' });
    vi.mocked(userManageApi.getProfile).mockResolvedValue(mockProfile);

    render(<AuthConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('authenticated').textContent).toBe('true');
    });

    // Simulate another tab signing out
    await act(async () => {
      mockChannel.onmessage?.({
        data: { type: 'SIGNED_OUT' },
      } as MessageEvent);
    });

    expect(vi.mocked(tokenStorage.clear)).toHaveBeenCalled();
    expect(mockDestroySocket).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('authenticated').textContent).toBe('false');
  });

  it('closes BroadcastChannel on unmount', async () => {
    vi.mocked(authApi.refresh).mockRejectedValue(new Error('no cookie'));

    const { unmount } = render(<AuthConsumer />, { wrapper });

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    unmount();

    expect(mockChannel.close).toHaveBeenCalledTimes(1);
  });
});
