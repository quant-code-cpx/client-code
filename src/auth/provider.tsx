import { useRef, useMemo, useEffect, useReducer, useCallback } from 'react';

import { clearAgentDrafts } from 'src/utils/agent-draft-storage';
import { clearResearchNoteDrafts } from 'src/utils/research-note-draft-storage';

import { authApi } from 'src/api/auth';
import { userManageApi } from 'src/api/user-manage';
import { tokenStorage, setAuthCallbacks } from 'src/api/client';
import { destroySocket, refreshSocketAuth } from 'src/lib/socket';

import { AuthContext } from './context';
import { authReducer } from './auth-reducer';

import type { AuthContextValue } from './context';

// ----------------------------------------------------------------------

/** BroadcastChannel 消息类型：跨标签页同步 token 刷新与登出事件 */
type TokenMessage = {
  type: 'TOKEN_REFRESHED' | 'SIGNED_IN';
  token: string;
  mustChangePassword?: boolean;
};
type AuthBroadcastMessage = TokenMessage | { type: 'SIGNED_OUT' };

const BROADCAST_CHANNEL_NAME = 'quant-auth';
const AUTH_SYNC_GRACE_MS = 250;

type AuthProviderProps = {
  children: React.ReactNode;
};

// ----------------------------------------------------------------------

export function AuthProvider({ children }: AuthProviderProps) {
  const [{ accessToken, userProfile, isLoading, mustChangePassword, passwordChanged }, dispatch] =
    useReducer(authReducer, {
      accessToken: null,
      userProfile: null,
      isLoading: true,
    });

  // BroadcastChannel 实例引用，用于跨标签页广播 token 变更
  const channelRef = useRef<BroadcastChannel | null>(null);
  // 身份变化重建业务子树，令牌轮换只更新凭据。资料另按请求顺序判定。
  const [sessionKey, resetSession] = useReducer((value: number) => value + 1, 0);
  const hasSession = useRef(false);
  const tokenRevision = useRef(0);
  const profileRevision = useRef(0);
  const sessionRestoreRef = useRef<Promise<{
    accessToken: string;
    mustChangePassword?: boolean;
    profileRequest?: number;
    userProfile: Awaited<ReturnType<typeof userManageApi.getProfile>> | null;
  }> | null>(null);

  const clearLocalSession = useCallback(
    (reason: 'logout' | 'password-changed' | 'remote-logout' | 'session-ended') => {
      tokenRevision.current += 1;
      profileRevision.current += 1;
      if (hasSession.current) resetSession();
      hasSession.current = false;
      tokenStorage.clear();
      destroySocket();
      // 刷新失败可能只是临时断网，保留按用户隔离的本地草稿供同一用户恢复。
      if (reason !== 'session-ended') {
        clearAgentDrafts();
        clearResearchNoteDrafts();
      }
      dispatch({ type: 'SIGN_OUT', passwordChanged: reason === 'password-changed' });
      if (reason === 'logout' || reason === 'password-changed')
        channelRef.current?.postMessage({ type: 'SIGNED_OUT' });
    },
    []
  );

  const loadProfile = useCallback(async () => {
    const request = ++profileRevision.current;
    const profile = await userManageApi.getProfile().catch(() => null);
    if (profileRevision.current === request) {
      dispatch({ type: 'PROFILE_LOADED', userProfile: profile });
    }
  }, []);

  const synchronizeToken = useCallback(
    (message: TokenMessage, broadcast: boolean) => {
      const { token, mustChangePassword: required, type } = message;
      tokenRevision.current += 1;
      const switching = hasSession.current && type === 'SIGNED_IN';
      const newSession = !hasSession.current || type === 'SIGNED_IN';
      if (type === 'SIGNED_IN' || required) {
        profileRevision.current += 1;
        if (hasSession.current) resetSession();
      }
      hasSession.current = true;
      if (type === 'SIGNED_IN') tokenStorage.clear();
      tokenStorage.set(token);
      if (required || switching) destroySocket();
      else refreshSocketAuth();
      dispatch({
        type: type === 'SIGNED_IN' ? 'SIGN_IN' : 'TOKEN_REFRESHED',
        accessToken: token,
        mustChangePassword: required,
      });
      if (broadcast) channelRef.current?.postMessage(message);

      if (!broadcast && !required && newSession) void loadProfile();
    },
    [loadProfile]
  );

  // 跨标签页同步：监听其他标签页的 token 刷新 / 登出事件
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;

    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channelRef.current = channel;

    channel.onmessage = (event: MessageEvent<AuthBroadcastMessage>) => {
      const msg = event.data;
      if (msg.type === 'TOKEN_REFRESHED' || msg.type === 'SIGNED_IN') {
        // 其他标签页刷新了 token，同步到本标签页内存
        synchronizeToken(msg, false);
      } else if (msg.type === 'SIGNED_OUT') {
        // 其他标签页已登出，本标签页同步清除状态
        clearLocalSession('remote-logout');
      }
    };

    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [clearLocalSession, synchronizeToken]);

  // 注册 API 客户端的回调，使 token 刷新和强制登出能同步到 React 状态及其他标签页
  useEffect(() => {
    setAuthCallbacks({
      onTokenRefreshed: (token, required) => {
        synchronizeToken({ type: 'TOKEN_REFRESHED', token, mustChangePassword: required }, true);
      },
      onUnauthorized: () => {
        clearLocalSession('session-ended');
        // 当前标签刷新失败不等于用户主动登出，不能让陈旧标签清空其他标签的会话。
      },
    });
  }, [clearLocalSession, synchronizeToken]);

  // 应用启动时：通过 refresh token cookie（HttpOnly，JS 不可读）静默恢复会话。
  // access token 不再持久化到 localStorage，每次启动必须走此流程。
  // 使用单次 dispatch 将 accessToken / userProfile / isLoading 一起更新，避免多次
  // 独立 setState 触发多余渲染，从而减少子组件（如用户管理列表）的重复请求。
  useEffect(() => {
    const restoreEpoch = tokenRevision.current;

    if (!sessionRestoreRef.current) {
      sessionRestoreRef.current = authApi
        .refresh()
        .then(async ({ accessToken: newToken, mustChangePassword: required }) => {
          // profile 接口受 Bearer 保护；必须先把刚刷新出的 token 写入内存，
          // 否则它会触发第二次 refresh，进而使本次 restore 的 epoch 失效。
          // 在显式登录/登出已改变会话后，陈旧 refresh 不得写入 token。
          if (tokenRevision.current !== restoreEpoch) {
            return { accessToken: newToken, userProfile: null };
          }

          hasSession.current = true;
          tokenStorage.set(newToken);
          if (required)
            return { accessToken: newToken, mustChangePassword: true, userProfile: null };
          const profileRequest = ++profileRevision.current;
          const profile = await userManageApi.getProfile().catch(() => null);
          return { accessToken: newToken, userProfile: profile, profileRequest };
        });
    }

    let active = true;
    sessionRestoreRef.current
      .then(
        ({
          accessToken: newToken,
          userProfile: profile,
          mustChangePassword: required,
          profileRequest,
        }) => {
          if (!active) return;
          if (tokenRevision.current !== restoreEpoch) {
            // 资料请求可能经 401 刷新凭据后成功。只接受同一身份的最新资料。
            if (profileRequest !== undefined && profileRevision.current === profileRequest) {
              dispatch({ type: 'PROFILE_LOADED', userProfile: profile });
            }
            return;
          }
          if (!required) refreshSocketAuth();
          channelRef.current?.postMessage({
            type: 'TOKEN_REFRESHED',
            token: newToken,
            ...(required && { mustChangePassword: true }),
          });
          // 单次 dispatch → 单次渲染，auth 状态原子更新
          dispatch({
            type: 'AUTH_SUCCESS',
            accessToken: newToken,
            userProfile: profile,
            mustChangePassword: required,
          });
        }
      )
      .catch(async () => {
        if (!active || tokenRevision.current !== restoreEpoch) return;

        // 并发标签可能刚完成轮换并广播新 Token。给广播一个极短窗口；若收到，
        // 复用它恢复当前标签，避免先失败的旧请求把成功登录态覆盖成登出。
        await new Promise((resolve) => setTimeout(resolve, AUTH_SYNC_GRACE_MS));
        if (!active || tokenRevision.current !== restoreEpoch) return;
        clearLocalSession('session-ended');
      });

    return () => {
      active = false;
    };
  }, [clearLocalSession]);

  const signIn = useCallback(
    (token: string, required = false) => {
      synchronizeToken({ type: 'SIGNED_IN', token, mustChangePassword: required }, true);
    },
    [synchronizeToken]
  );

  const signOut = useCallback(
    async (reason?: 'password-changed') => {
      // 先让请求同步读取本次会话的令牌，不等待网络响应就清理本地状态。
      const logout = authApi.logout();
      clearLocalSession(reason ?? 'logout');
      await logout.catch(() => undefined);
    },
    [clearLocalSession]
  );

  const isAuthenticated = Boolean(accessToken);
  const value: AuthContextValue = useMemo(
    () => ({
      isAuthenticated,
      isLoading,
      mustChangePassword,
      passwordChanged,
      role: userProfile?.role ?? null,
      userProfile,
      signIn,
      loadProfile,
      signOut,
    }),
    [
      isAuthenticated,
      isLoading,
      mustChangePassword,
      passwordChanged,
      userProfile,
      signIn,
      loadProfile,
      signOut,
    ]
  );

  return (
    <AuthContext.Provider key={sessionKey} value={value}>
      {children}
    </AuthContext.Provider>
  );
}
