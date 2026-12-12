import type { Socket } from 'socket.io-client';
import type { SocketStatus } from 'src/lib/socket';
import type { ViolationItem } from 'src/api/portfolio';
import type { AgentRunStatus } from 'src/types/agent/generated';
import type {
  ScreenerSubscriptionAlertPayload,
  ScreenerSubscriptionFailedPayload,
} from 'src/api/screener-subscription';
import type {
  RepairSummary,
  SyncRuntimeTask,
  QualityCheckSummary,
  SyncRuntimeSnapshot,
} from 'src/api/tushare-sync';

import {
  useRef,
  useMemo,
  useState,
  useEffect,
  useContext,
  useCallback,
  createContext,
} from 'react';

import { fmtTradeDate } from 'src/utils/format-time';

import { useAuth } from 'src/auth';
import { getSocket, destroySocket, getSocketStatus, onSocketStatusChange } from 'src/lib/socket';

// ----------------------------------------------------------------------
// WebSocket 推送的同步事件类型定义
// 对应后端 events.gateway.ts 的广播事件
// ----------------------------------------------------------------------

export type SyncStartedPayload = {
  runId?: string;
  trigger: string;
  mode: string;
};

export type SyncCompletedPayload = {
  runId?: string;
  trigger: string;
  mode: string;
  executedTasks: string[];
  skippedTasks: string[];
  failedTasks: string[];
  targetTradeDate: string | null;
  elapsedSeconds: number;
};

export type SyncFailedPayload = {
  runId?: string;
  trigger: string;
  mode: string;
  reason: string;
};

export type SyncProgressPayload = SyncRuntimeTask & { runId?: string };

export type SyncOverallProgressPayload = {
  runId?: string;
  completedTasks: number;
  totalTasks: number;
  percentage: number;
  elapsedMs: number;
  estimatedRemainingMs?: number;
};

// 风控违规推送
export type RiskViolationPayload = {
  portfolioId: string;
  portfolioName: string;
  violations: ViolationItem[];
  checkedAt: string;
};

export type AgentRunUpdatedPayload = {
  runId: string;
  status: AgentRunStatus;
  lastSequence: number;
  updatedAt: string;
};

// 通知列表条目类型，与 NotificationsPopover 保持一致
export type SyncNotificationItem = {
  id: string;
  type:
    | 'tushare-sync-completed'
    | 'tushare-sync-failed'
    | 'risk-violation'
    | 'screener-subscription-alert'
    | 'screener-subscription-failed';
  title: string;
  description: string;
  avatarUrl: string | null;
  isUnRead: boolean;
  postedAt: number;
  payload:
    | SyncCompletedPayload
    | SyncFailedPayload
    | RiskViolationPayload
    | ScreenerSubscriptionAlertPayload
    | ScreenerSubscriptionFailedPayload;
};

// ----------------------------------------------------------------------

type ConnectionState = {
  socketStatus: SocketStatus;
  isConnected: boolean;
  reconnect: () => void;
};

type SyncState = {
  isSyncing: boolean;
  lastSyncResult: SyncCompletedPayload | null;
  lastSyncError: SyncFailedPayload | null;
  clearLastResult: () => void;
};

type NotificationState = {
  notifications: SyncNotificationItem[];
  markNotificationRead: (id: string) => void;
  markAllRead: () => void;
};

const ConnectionContext = createContext<ConnectionState | null>(null);
const NotificationsContext = createContext<NotificationState | null>(null);
const SyncStateContext = createContext<SyncState | null>(null);
const RuntimeContext = createContext<SyncRuntimeSnapshot | null>(null);
const QualityContext = createContext<QualityCheckSummary | null>(null);
const AgentUpdateContext = createContext<AgentRunUpdatedPayload | null>(null);

export function useSyncNotification() {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error('useSyncNotification 必须在 SyncNotificationProvider 内部使用');
  return value;
}

export function useSyncConnection() {
  const value = useContext(ConnectionContext);
  if (!value) throw new Error('useSyncConnection 必须在 SyncNotificationProvider 内部使用');
  return value;
}

export function useSyncState() {
  const value = useContext(SyncStateContext);
  if (!value) throw new Error('useSyncState 必须在 SyncNotificationProvider 内部使用');
  return value;
}

export function useSyncRuntime() {
  return useContext(RuntimeContext);
}

export function useLastQualitySummary() {
  return useContext(QualityContext);
}

export function useLastAgentRunUpdate() {
  return useContext(AgentUpdateContext);
}

// ----------------------------------------------------------------------

// 最多保留的通知条数
// Socket 只用于实时提示；重连后的权威状态由各业务 REST/SSE 请求恢复。
const MAX_NOTIFICATIONS = 50;

let _notifCounter = 0;

function generateId(): string {
  _notifCounter += 1;
  return `sync-notif-${Date.now()}-${_notifCounter}`;
}

// ----------------------------------------------------------------------

type ProviderProps = {
  children: React.ReactNode;
  realtimeEnabled?: boolean;
};

export function SyncNotificationProvider({
  children,
  realtimeEnabled = import.meta.env.VITE_DEMO_MODE !== 'true' &&
    import.meta.env.VITE_REALTIME_ENABLED !== 'false',
}: ProviderProps) {
  const { isAuthenticated } = useAuth();
  const [socketStatus, setSocketStatus] = useState<SocketStatus>(getSocketStatus());
  const [runtimeSnapshot, setRuntimeSnapshot] = useState<SyncRuntimeSnapshot | null>(null);
  const isSyncing = runtimeSnapshot?.status === 'RUNNING';
  const [lastSyncResult, setLastSyncResult] = useState<SyncCompletedPayload | null>(null);
  const [lastSyncError, setLastSyncError] = useState<SyncFailedPayload | null>(null);
  const [notifications, setNotifications] = useState<SyncNotificationItem[]>([]);
  const [lastQualitySummary, setLastQualitySummary] = useState<QualityCheckSummary | null>(null);
  const [lastAgentRunUpdate, setLastAgentRunUpdate] = useState<AgentRunUpdatedPayload | null>(null);

  // 保存 socket 引用，避免重复订阅
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !realtimeEnabled) {
      destroySocket();
      socketRef.current = null;
      return undefined;
    }

    const socket = getSocket();
    socketRef.current = socket;

    socket.connect();
    setSocketStatus(getSocketStatus());
    const offStatus = onSocketStatusChange(setSocketStatus);

    const handleStarted = (payload: SyncStartedPayload) => {
      setLastSyncResult(null);
      setLastSyncError(null);
      const now = new Date().toISOString();
      setRuntimeSnapshot({
        status: 'RUNNING',
        runId: payload.runId ?? null,
        sequence: 1,
        trigger: payload.trigger,
        mode: payload.mode === 'full' ? 'full' : 'incremental',
        startedAt: now,
        updatedAt: now,
        heartbeatExpiresAt: null,
        completedTasks: 0,
        totalTasks: 0,
        percentage: 0,
        elapsedMs: 0,
        estimatedRemainingMs: null,
        activeTasks: [],
        queue: { position: 0, total: 0 },
      });
    };

    const handleCompleted = (payload: SyncCompletedPayload) => {
      setRuntimeSnapshot((current) =>
        payload.runId && current?.runId && payload.runId !== current.runId ? current : null
      );
      setLastSyncResult(payload);

      const hasFailed = payload.failedTasks.length > 0;
      const failedPart = hasFailed ? `，失败 ${payload.failedTasks.length} 个` : '';
      const description =
        `耗时 ${payload.elapsedSeconds.toFixed(1)} 秒，` +
        `成功 ${payload.executedTasks.length} 个，` +
        `跳过 ${payload.skippedTasks.length} 个` +
        failedPart;

      const item: SyncNotificationItem = {
        id: generateId(),
        type: 'tushare-sync-completed',
        title: hasFailed ? '数据同步完成（有失败任务）' : '数据同步成功',
        description,
        avatarUrl: null,
        isUnRead: true,
        postedAt: Date.now(),
        payload,
      };

      setNotifications((prev) => [item, ...prev.slice(0, MAX_NOTIFICATIONS - 1)]);
    };

    const handleFailed = (payload: SyncFailedPayload) => {
      // 被拒绝的手动任务仍需提示，但不能清空另一轮自动同步的运行态。
      setRuntimeSnapshot((current) =>
        payload.runId && current?.runId && payload.runId !== current.runId ? current : null
      );
      setLastSyncError(payload);

      const item: SyncNotificationItem = {
        id: generateId(),
        type: 'tushare-sync-failed',
        title: '数据同步异常',
        description: payload.reason,
        avatarUrl: null,
        isUnRead: true,
        postedAt: Date.now(),
        payload,
      };

      setNotifications((prev) => [item, ...prev.slice(0, MAX_NOTIFICATIONS - 1)]);
    };

    const handleProgress = (payload: SyncProgressPayload) => {
      setRuntimeSnapshot((current) => {
        if (!current || (payload.runId && current.runId && payload.runId !== current.runId))
          return current;
        return {
          ...current,
          sequence: current.sequence + 1,
          updatedAt: new Date().toISOString(),
          activeTasks: [
            ...current.activeTasks.filter((item) => item.task !== payload.task),
            payload,
          ],
        };
      });
    };

    const handleOverallProgress = (payload: SyncOverallProgressPayload) => {
      setRuntimeSnapshot((current) => {
        if (!current || (payload.runId && current.runId && payload.runId !== current.runId))
          return current;
        return {
          ...current,
          sequence: current.sequence + 1,
          updatedAt: new Date().toISOString(),
          completedTasks: payload.completedTasks,
          totalTasks: payload.totalTasks,
          percentage: payload.percentage,
          elapsedMs: payload.elapsedMs,
          estimatedRemainingMs: payload.estimatedRemainingMs ?? null,
        };
      });
    };

    socket.on('tushare_sync_started', handleStarted);
    socket.on('tushare_sync_completed', handleCompleted);
    socket.on('tushare_sync_failed', handleFailed);
    socket.on('tushare_sync_progress', handleProgress);
    socket.on('tushare_sync_overall_progress', handleOverallProgress);

    // ── Phase 4 新增事件 ──
    const handleQualityCompleted = (summary: QualityCheckSummary) => {
      setLastQualitySummary(summary);
    };

    const handleAutoRepairQueued = (_repair: RepairSummary) => {
      // payload 由消费侧 DataQualityTab 使用，此处仅做存储触发
    };

    socket.on('data_quality_completed', handleQualityCompleted);
    socket.on('auto_repair_queued', handleAutoRepairQueued);

    // ── 风控违规推送 ──
    const handleRiskViolation = (payload: RiskViolationPayload) => {
      const count = payload.violations.length;
      const desc = payload.violations
        .slice(0, 3)
        .map((v) => v.message)
        .join('；');

      const item: SyncNotificationItem = {
        id: generateId(),
        type: 'risk-violation',
        title: `组合「${payload.portfolioName}」触发 ${count} 条风控违规`,
        description: count > 3 ? `${desc}…等 ${count} 条` : desc,
        avatarUrl: null,
        isUnRead: true,
        postedAt: Date.now(),
        payload,
      };

      setNotifications((prev) => [item, ...prev.slice(0, MAX_NOTIFICATIONS - 1)]);
    };

    socket.on('risk_violation', handleRiskViolation);

    // ── 条件订阅命中推送（全局通知） ──
    const handleScreenerSubscriptionAlert = (payload: ScreenerSubscriptionAlertPayload) => {
      const newCount = payload.newEntryCodes?.length ?? 0;
      const exitCount = payload.exitCodes?.length ?? 0;
      const subName = payload.subscriptionName ?? `订阅 #${payload.subscriptionId}`;
      const desc =
        `${payload.tradeDate ? `${fmtTradeDate(payload.tradeDate)} ` : ''}` +
        `命中 ${payload.totalMatch ?? 0} 只，` +
        `新增 ${newCount} 只` +
        (exitCount > 0 ? `，退出 ${exitCount} 只` : '');

      const item: SyncNotificationItem = {
        id: generateId(),
        type: 'screener-subscription-alert',
        title: `条件订阅「${subName}」有新进入股票`,
        description: desc,
        avatarUrl: null,
        isUnRead: true,
        postedAt: Date.now(),
        payload,
      };

      setNotifications((prev) => [item, ...prev.slice(0, MAX_NOTIFICATIONS - 1)]);
    };

    socket.on('screener_subscription_alert', handleScreenerSubscriptionAlert);

    // 失败事件只在订阅因连续失败转为 ERROR 时发送，需进入全局通知中心。
    const handleScreenerSubscriptionFailed = (payload: ScreenerSubscriptionFailedPayload) => {
      const item: SyncNotificationItem = {
        id: generateId(),
        type: 'screener-subscription-failed',
        title: `条件订阅 #${payload.subscriptionId} 已进入异常状态`,
        description:
          `${fmtTradeDate(payload.tradeDate)}：${payload.error}` +
          `（${payload.errorCode}），连续失败 ${payload.consecutiveFails} 次`,
        avatarUrl: null,
        isUnRead: true,
        postedAt: Date.now(),
        payload,
      };

      setNotifications((prev) => [item, ...prev.slice(0, MAX_NOTIFICATIONS - 1)]);
    };

    socket.on('screener_subscription_failed', handleScreenerSubscriptionFailed);

    const handleAgentRunUpdated = (payload: AgentRunUpdatedPayload) => {
      setLastAgentRunUpdate(payload);
    };

    socket.on('agent_run_updated', handleAgentRunUpdated);

    return () => {
      socket.off('tushare_sync_started', handleStarted);
      socket.off('tushare_sync_completed', handleCompleted);
      socket.off('tushare_sync_failed', handleFailed);
      socket.off('tushare_sync_progress', handleProgress);
      socket.off('tushare_sync_overall_progress', handleOverallProgress);
      socket.off('data_quality_completed', handleQualityCompleted);
      socket.off('auto_repair_queued', handleAutoRepairQueued);
      socket.off('risk_violation', handleRiskViolation);
      socket.off('screener_subscription_alert', handleScreenerSubscriptionAlert);
      socket.off('screener_subscription_failed', handleScreenerSubscriptionFailed);
      socket.off('agent_run_updated', handleAgentRunUpdated);
      offStatus();
      destroySocket();
    };
  }, [isAuthenticated, realtimeEnabled]);

  const reconnect = useCallback(() => {
    if (!isAuthenticated || !realtimeEnabled) return;
    const socket = socketRef.current ?? getSocket();
    socketRef.current = socket;
    if (!socket.connected) socket.connect();
  }, [isAuthenticated, realtimeEnabled]);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isUnRead: false } : n)));
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isUnRead: false })));
  }, []);

  const clearLastResult = useCallback(() => {
    setLastSyncResult(null);
    setLastSyncError(null);
  }, []);

  const connection = useMemo(
    () => ({ socketStatus, isConnected: socketStatus === 'connected', reconnect }),
    [socketStatus, reconnect]
  );
  const feed = useMemo(
    () => ({ notifications, markNotificationRead, markAllRead }),
    [notifications, markNotificationRead, markAllRead]
  );
  const syncState = useMemo(
    () => ({ isSyncing, lastSyncResult, lastSyncError, clearLastResult }),
    [isSyncing, lastSyncResult, lastSyncError, clearLastResult]
  );

  return (
    <ConnectionContext.Provider value={connection}>
      <NotificationsContext.Provider value={feed}>
        <SyncStateContext.Provider value={syncState}>
          <RuntimeContext.Provider value={runtimeSnapshot}>
            <QualityContext.Provider value={lastQualitySummary}>
              <AgentUpdateContext.Provider value={lastAgentRunUpdate}>
                {children}
              </AgentUpdateContext.Provider>
            </QualityContext.Provider>
          </RuntimeContext.Provider>
        </SyncStateContext.Provider>
      </NotificationsContext.Provider>
    </ConnectionContext.Provider>
  );
}
