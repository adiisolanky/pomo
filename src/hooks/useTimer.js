import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TIMER_SETTINGS,
  TIMER_TYPES,
  TIMER_TYPE_META,
  computeRemainingMs,
  createIdleTimerState,
  getDurationMs,
  getNextSessionType,
} from '../utils/timerUtils';
import { recordStudySession } from '../supabase/db';
import { useAuth } from './useAuth';
import { useRoom } from './useRoom';
import { useNotification } from '../context/NotificationContext';

function getStorageKey(uid) {
  return `parallel_ind_timer_${uid || 'anon'}`;
}

function loadLocalTimer(uid, settings) {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return createIdleTimerState(TIMER_TYPES.FOCUS, settings, 0);
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.sessionType || !parsed.durationMs) {
      return createIdleTimerState(TIMER_TYPES.FOCUS, settings, 0);
    }
    return parsed;
  } catch {
    return createIdleTimerState(TIMER_TYPES.FOCUS, settings, 0);
  }
}

function saveLocalTimer(uid, state) {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function useTimer() {
  const { user, profile } = useAuth();
  const {
    room,
    roomId,
    realtimeReady,
    sharedTimer,
    dailyGoalMinutes,
    applyLocalStatsIncrement,
    updatePresence,
    syncSharedTimer,
    publishEvent,
  } = useRoom();
  const { notify } = useNotification();

  const settings = useMemo(
    () => ({
      focusMinutes:
        profile?.preferences?.focusMinutes ??
        room?.settings?.focusMinutes ??
        DEFAULT_TIMER_SETTINGS.focusMinutes,
      shortBreakMinutes:
        profile?.preferences?.shortBreakMinutes ??
        room?.settings?.shortBreakMinutes ??
        DEFAULT_TIMER_SETTINGS.shortBreakMinutes,
      longBreakMinutes:
        profile?.preferences?.longBreakMinutes ??
        room?.settings?.longBreakMinutes ??
        DEFAULT_TIMER_SETTINGS.longBreakMinutes,
      longBreakInterval: DEFAULT_TIMER_SETTINGS.longBreakInterval,
    }),
    [profile?.preferences, room?.settings]
  );

  // Mode: 'independent' (default) | 'shared'
  const [timerMode, setTimerMode] = useState('independent');
  const [indState, setIndState] = useState(() => loadLocalTimer(user?.uid, settings));
  const [nowMs, setNowMs] = useState(() => Date.now());

  const completedGuardRef = useRef(new Set());
  const soundEnabled = profile?.preferences?.soundEnabled ?? true;
  const notificationsEnabled = profile?.preferences?.notificationsEnabled ?? false;

  useEffect(() => {
    if (!user?.uid) return;
    setIndState(loadLocalTimer(user.uid, settings));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;
    saveLocalTimer(user.uid, indState);
  }, [user?.uid, indState]);

  const activeState = useMemo(() => {
    if (timerMode === 'shared') {
      if (sharedTimer && sharedTimer.sessionType) {
        return sharedTimer;
      }
      return createIdleTimerState(TIMER_TYPES.FOCUS, settings, 0);
    }
    return indState;
  }, [timerMode, sharedTimer, indState, settings]);

  const remainingMs = computeRemainingMs(activeState, nowMs);

  // Lightweight UI tick ONLY while running — zero database writes per second
  useEffect(() => {
    if (activeState.status !== 'running') {
      setNowMs(Date.now());
      return () => {};
    }

    const tick = () => setNowMs(Date.now());
    tick();
    const id = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeState.status, activeState.endsAt]);

  // Push presence snapshot to Supabase Realtime Presence on state transitions only
  const pushPresence = useCallback(
    async (state, modeOverride = timerMode) => {
      if (!roomId || !user?.uid || !realtimeReady) return;
      const meta = TIMER_TYPE_META[state.sessionType] || TIMER_TYPE_META.focus;
      const status = state.status === 'running' ? meta.presenceStatus : 'idle';

      await updatePresence({
        status,
        sessionType: state.sessionType,
        mode: modeOverride,
        isPaused: state.status !== 'running',
        startedAt: state.startedAt || null,
        endsAt: state.status === 'running' ? state.endsAt || null : null,
        remainingMs: state.status === 'running' ? null : state.remainingMs ?? state.durationMs,
        completedCount: state.completedCount || 0,
        displayName: profile?.displayName || user.displayName || 'Student',
      });
    },
    [roomId, user?.uid, user?.displayName, realtimeReady, timerMode, profile?.displayName, updatePresence]
  );

  useEffect(() => {
    if (!realtimeReady) return;
    pushPresence(activeState, timerMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realtimeReady]);

  // Atomic, deduplicated session recording via Supabase Postgres RPC
  const finalizeSession = useCallback(
    async ({ sessionId, sessionType, durationMs, startedAt, completedAt, status, mode }) => {
      if (!roomId || !user?.uid || !sessionId) return;
      if (completedGuardRef.current.has(sessionId)) return;
      completedGuardRef.current.add(sessionId);

      const plannedMinutes = Math.max(1, Math.round((durationMs || 60000) / 60000));
      const actualMinutes =
        status === 'completed'
          ? plannedMinutes
          : Math.max(0, Math.round(((completedAt - (startedAt || completedAt)) / 60000)));

      try {
        const result = await recordStudySession({
          sessionId: `${sessionId}_${user.uid}`,
          roomId,
          durationMinutes: status === 'completed' ? plannedMinutes : actualMinutes,
          plannedDurationMinutes: plannedMinutes,
          startedAt: startedAt || completedAt,
          completedAt,
          status,
          sessionType,
          mode,
        });

        if (result.recorded && status === 'completed' && sessionType === TIMER_TYPES.FOCUS) {
          applyLocalStatsIncrement({
            userId: user.uid,
            minutes: plannedMinutes,
            dateKey: result.dateKey,
          });

          publishEvent({
            type: 'partner_completed',
            duration: plannedMinutes,
          });

          if (
            dailyGoalMinutes > 0 &&
            result.previousFocusMinutes < dailyGoalMinutes &&
            result.newFocusMinutes >= dailyGoalMinutes
          ) {
            notify({
              title: 'Daily focus goal achieved',
              description: `You reached ${dailyGoalMinutes} minutes of focus today.`,
              tone: 'mint',
              sound: 'goal',
              browser: true,
              soundEnabled,
              notificationsEnabled,
            });
            publishEvent({
              type: 'daily_goal',
              message: `${profile?.displayName || 'Your partner'} hit the daily focus goal!`,
            });
          }
        }
      } catch (err) {
        console.error('Failed to record study session:', err);
        completedGuardRef.current.delete(sessionId);
      }
    },
    [
      roomId,
      user?.uid,
      applyLocalStatsIncrement,
      publishEvent,
      dailyGoalMinutes,
      notify,
      soundEnabled,
      notificationsEnabled,
      profile?.displayName,
    ]
  );

  // Detect timer completion (including missed completion after browser refresh)
  useEffect(() => {
    if (activeState.status !== 'running' || typeof activeState.endsAt !== 'number') return;
    if (remainingMs > 0) return;

    const finishId = activeState.sessionId || `${timerMode}_${activeState.startedAt}`;
    if (completedGuardRef.current.has(`ui_${finishId}`)) return;
    completedGuardRef.current.add(`ui_${finishId}`);

    const completedAt = activeState.endsAt;
    const isFocus = activeState.sessionType === TIMER_TYPES.FOCUS;
    const nextCompletedCount = isFocus
      ? (activeState.completedCount || 0) + 1
      : activeState.completedCount || 0;
    const nextType = getNextSessionType(
      activeState.sessionType,
      activeState.completedCount || 0,
      settings.longBreakInterval
    );
    const nextState = createIdleTimerState(nextType, settings, nextCompletedCount);

    notify({
      title: isFocus ? 'Focus session completed' : 'Break completed',
      description: isFocus
        ? `Great work. Ready for a ${nextType === TIMER_TYPES.LONG_BREAK ? 'long' : 'short'} break?`
        : 'Time to ease back into focus mode.',
      tone: isFocus ? 'lavender' : 'pink',
      sound: isFocus ? 'complete' : 'break',
      browser: true,
      soundEnabled,
      notificationsEnabled,
      duration: 6000,
    });

    finalizeSession({
      sessionId: finishId,
      sessionType: activeState.sessionType,
      durationMs: activeState.durationMs,
      startedAt: activeState.startedAt,
      completedAt,
      status: 'completed',
      mode: timerMode,
    });

    if (timerMode === 'shared' && roomId) {
      syncSharedTimer({
        ...nextState,
        active: true,
        startedBy: user?.uid || null,
        participants: sharedTimer?.participants || {},
      });
      pushPresence(nextState, 'shared');
    } else {
      setIndState(nextState);
      pushPresence(nextState, 'independent');
    }
  }, [
    remainingMs,
    activeState,
    timerMode,
    settings,
    notify,
    soundEnabled,
    notificationsEnabled,
    finalizeSession,
    roomId,
    syncSharedTimer,
    user?.uid,
    sharedTimer?.participants,
    pushPresence,
  ]);

  const switchTimerMode = useCallback(
    async (newMode) => {
      if (newMode === timerMode) return;

      if (timerMode === 'shared' && user?.uid) {
        const nextParticipants = { ...(sharedTimer?.participants || {}) };
        delete nextParticipants[user.uid];
        const base = sharedTimer || createIdleTimerState(TIMER_TYPES.FOCUS, settings, 0);
        await syncSharedTimer({ ...base, participants: nextParticipants });
      }

      setTimerMode(newMode);

      if (newMode === 'shared' && user?.uid) {
        const base = sharedTimer || createIdleTimerState(TIMER_TYPES.FOCUS, settings, 0);
        const nextParticipants = {
          ...(base.participants || {}),
          [user.uid]: {
            displayName: profile?.displayName || user.displayName || 'Student',
            avatarColor: profile?.avatarColor || '#B8A5FF',
            joinedAt: Date.now(),
          },
        };
        const joinedState = { ...base, active: true, participants: nextParticipants };
        await syncSharedTimer(joinedState);
        publishEvent({ type: 'partner_joined_shared' });
        pushPresence(joinedState, 'shared');
      } else {
        pushPresence(indState, 'independent');
      }
    },
    [
      timerMode,
      user?.uid,
      user?.displayName,
      profile?.displayName,
      profile?.avatarColor,
      sharedTimer,
      settings,
      syncSharedTimer,
      publishEvent,
      pushPresence,
      indState,
    ]
  );

  const startOrResume = useCallback(async () => {
    const now = Date.now();
    const isFreshStart = activeState.status === 'idle';
    const rem = isFreshStart
      ? activeState.durationMs || getDurationMs(activeState.sessionType, settings)
      : computeRemainingMs(activeState, now);

    const startedAt = isFreshStart ? now : activeState.startedAt || now;
    const sessionId =
      activeState.sessionId && !isFreshStart
        ? activeState.sessionId
        : `${timerMode}_${startedAt}`;

    const nextState = {
      ...activeState,
      status: 'running',
      durationMs: activeState.durationMs || getDurationMs(activeState.sessionType, settings),
      startedAt,
      endsAt: now + rem,
      remainingMs: null,
      sessionId,
    };

    if (timerMode === 'shared' && roomId) {
      const participants = {
        ...(sharedTimer?.participants || {}),
        ...(user?.uid
          ? {
              [user.uid]: {
                displayName: profile?.displayName || user.displayName || 'Student',
                avatarColor: profile?.avatarColor || '#B8A5FF',
                joinedAt: Date.now(),
              },
            }
          : {}),
      };
      await syncSharedTimer({
        ...nextState,
        active: true,
        startedBy: user?.uid || null,
        participants,
      });
    } else {
      setIndState(nextState);
    }

    pushPresence(nextState);
    if (isFreshStart && nextState.sessionType === TIMER_TYPES.FOCUS) {
      publishEvent({
        type: 'partner_started',
        duration: Math.round(nextState.durationMs / 60000),
      });
    }
  }, [
    timerMode,
    activeState,
    settings,
    roomId,
    sharedTimer?.participants,
    syncSharedTimer,
    user?.uid,
    user?.displayName,
    profile?.displayName,
    profile?.avatarColor,
    pushPresence,
    publishEvent,
  ]);

  const pause = useCallback(async () => {
    if (activeState.status !== 'running') return;
    const now = Date.now();
    const rem = computeRemainingMs(activeState, now);

    const nextState = {
      ...activeState,
      status: 'paused',
      endsAt: null,
      remainingMs: rem,
    };

    if (timerMode === 'shared' && roomId) {
      await syncSharedTimer({
        ...nextState,
        active: true,
        participants: sharedTimer?.participants || {},
      });
    } else {
      setIndState(nextState);
    }
    pushPresence(nextState);
  }, [activeState, timerMode, roomId, syncSharedTimer, sharedTimer?.participants, pushPresence]);

  const reset = useCallback(async () => {
    const durationMs = getDurationMs(activeState.sessionType, settings);
    const nextState = createIdleTimerState(
      activeState.sessionType,
      settings,
      activeState.completedCount || 0
    );
    nextState.durationMs = durationMs;
    nextState.remainingMs = durationMs;

    if (timerMode === 'shared' && roomId) {
      await syncSharedTimer({
        ...nextState,
        active: true,
        startedBy: user?.uid || null,
        participants: sharedTimer?.participants || {},
      });
    } else {
      setIndState(nextState);
    }
    pushPresence(nextState);
  }, [
    activeState.sessionType,
    activeState.completedCount,
    settings,
    timerMode,
    roomId,
    syncSharedTimer,
    user?.uid,
    sharedTimer?.participants,
    pushPresence,
  ]);

  const skip = useCallback(async () => {
    const now = Date.now();
    if (activeState.startedAt && activeState.sessionId && activeState.status !== 'idle') {
      finalizeSession({
        sessionId: activeState.sessionId,
        sessionType: activeState.sessionType,
        durationMs: activeState.durationMs,
        startedAt: activeState.startedAt,
        completedAt: now,
        status: 'skipped',
        mode: timerMode,
      });
    }

    const nextType = getNextSessionType(
      activeState.sessionType,
      activeState.completedCount || 0,
      settings.longBreakInterval
    );
    const nextState = createIdleTimerState(
      nextType,
      settings,
      activeState.completedCount || 0
    );

    if (timerMode === 'shared' && roomId) {
      await syncSharedTimer({
        ...nextState,
        active: true,
        startedBy: user?.uid || null,
        participants: sharedTimer?.participants || {},
      });
    } else {
      setIndState(nextState);
    }
    pushPresence(nextState);
  }, [
    timerMode,
    activeState,
    finalizeSession,
    settings,
    roomId,
    syncSharedTimer,
    user?.uid,
    sharedTimer?.participants,
    pushPresence,
  ]);

  const selectSessionType = useCallback(
    async (newType) => {
      if (activeState.status === 'running') return;
      const nextState = createIdleTimerState(
        newType,
        settings,
        activeState.completedCount || 0
      );

      if (timerMode === 'shared' && roomId) {
        await syncSharedTimer({
          ...nextState,
          active: true,
          startedBy: user?.uid || null,
          participants: sharedTimer?.participants || {},
        });
      } else {
        setIndState(nextState);
      }
      pushPresence(nextState);
    },
    [
      activeState.status,
      activeState.completedCount,
      settings,
      timerMode,
      roomId,
      syncSharedTimer,
      user?.uid,
      sharedTimer?.participants,
      pushPresence,
    ]
  );

  const applySettingsUpdate = useCallback(
    (newSettings) => {
      if (indState.status === 'idle') {
        const durationMs = getDurationMs(indState.sessionType, newSettings);
        setIndState((prev) => ({
          ...prev,
          durationMs,
          remainingMs: durationMs,
        }));
      }
    },
    [indState.status, indState.sessionType]
  );

  const progressRatio = useMemo(() => {
    const total = activeState.durationMs || getDurationMs(activeState.sessionType, settings);
    if (total <= 0) return 0;
    return Math.min(1, Math.max(0, 1 - remainingMs / total));
  }, [activeState.durationMs, activeState.sessionType, settings, remainingMs]);

  return {
    timerMode,
    settings,
    state: activeState,
    remainingMs,
    progressRatio,
    sharedParticipants: sharedTimer?.participants || {},
    serverTimeOffset: 0,
    switchTimerMode,
    startOrResume,
    pause,
    reset,
    skip,
    selectSessionType,
    applySettingsUpdate,
  };
}
