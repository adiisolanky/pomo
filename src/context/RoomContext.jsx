import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createPrivateRoom,
  joinPrivateRoomByCode,
  leavePrivateRoom,
  fetchRoomWithMembers,
  updateRoomSettings,
  saveSharedTimerToDb,
  fetchRoomDailyStats,
} from '../supabase/db';
import {
  createRoomChannel,
  removeRoomChannel,
  trackChannelPresence,
  broadcastChannelEvent,
} from '../supabase/realtime';
import { getLocalDateKey, getLastNDaysKeys } from '../utils/dateUtils';
import { summarizeDailyStats } from '../utils/analyticsUtils';
import { useAuth } from '../hooks/useAuth';
import { useNotification } from './NotificationContext';

export const RoomContext = createContext(null);

export function RoomProvider({ children }) {
  const { user, profile, setProfileRoomId } = useAuth();
  const { notify } = useNotification();

  const [room, setRoom] = useState(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomError, setRoomError] = useState(null);
  const [realtimeReady, setRealtimeReady] = useState(false);
  const [presence, setPresence] = useState({});
  const [sharedTimer, setSharedTimer] = useState(null);
  const [dailyStats, setDailyStats] = useState([]);
  const [statsLoading, setStatsLoading] = useState(false);

  const channelRef = useRef(null);
  const boardHandlersRef = useRef({
    onStroke: null,
    onUndo: null,
    onClear: null,
  });
  const prefsRef = useRef({ soundEnabled: true, notificationsEnabled: false });

  useEffect(() => {
    prefsRef.current = {
      soundEnabled: profile?.preferences?.soundEnabled ?? true,
      notificationsEnabled: profile?.preferences?.notificationsEnabled ?? false,
    };
  }, [profile?.preferences?.soundEnabled, profile?.preferences?.notificationsEnabled]);

  const activeRoomId = profile?.roomId || null;

  const refreshDailyStats = useCallback(async () => {
    if (!activeRoomId) {
      setDailyStats([]);
      return [];
    }
    setStatsLoading(true);
    try {
      const rows = await fetchRoomDailyStats(activeRoomId);
      setDailyStats(rows);
      return rows;
    } catch (err) {
      console.error('Failed to fetch daily stats:', err);
      return [];
    } finally {
      setStatsLoading(false);
    }
  }, [activeRoomId]);

  const refreshRoom = useCallback(async (roomIdToLoad = activeRoomId) => {
    if (!roomIdToLoad) {
      setRoom(null);
      return null;
    }
    try {
      const loaded = await fetchRoomWithMembers(roomIdToLoad);
      setRoom(loaded);
      if (loaded?.sharedTimer) {
        setSharedTimer(loaded.sharedTimer);
      }
      return loaded;
    } catch (err) {
      console.error('Failed to load room:', err);
      setRoomError(err.message);
      return null;
    }
  }, [activeRoomId]);

  useEffect(() => {
    if (!activeRoomId || !user) {
      setRoom(null);
      setPresence({});
      setSharedTimer(null);
      setRealtimeReady(false);
      setDailyStats([]);
      if (channelRef.current) {
        removeRoomChannel(channelRef.current);
        channelRef.current = null;
      }
      return () => {};
    }

    let cancelled = false;
    setRoomLoading(true);
    setRoomError(null);

    refreshRoom(activeRoomId).finally(() => {
      if (!cancelled) setRoomLoading(false);
    });
    refreshDailyStats();

    const channel = createRoomChannel({
      roomId: activeRoomId,
      userId: user.uid,
      onPresenceChange: (nextPresence) => {
        if (!cancelled) setPresence(nextPresence);
      },
      onSharedTimerSync: (nextShared) => {
        if (!cancelled) setSharedTimer(nextShared);
      },
      onBoardStroke: (stroke) => {
        boardHandlersRef.current.onStroke?.(stroke);
      },
      onBoardUndo: (strokeId) => {
        boardHandlersRef.current.onUndo?.(strokeId);
      },
      onBoardClear: () => {
        boardHandlersRef.current.onClear?.();
      },
      onMembershipChange: () => {
        if (!cancelled) refreshRoom(activeRoomId);
      },
      onEvent: (event) => {
        if (!event || event.uid === user.uid) return;
        const { soundEnabled, notificationsEnabled } = prefsRef.current;

        if (event.type === 'partner_started') {
          notify({
            title: `${event.displayName || 'Your partner'} started focusing`,
            description: event.duration ? `${event.duration} minute session` : 'Focus session in progress',
            tone: 'pink',
            sound: 'partner',
            browser: true,
            soundEnabled,
            notificationsEnabled,
          });
        } else if (event.type === 'partner_completed') {
          notify({
            title: `${event.displayName || 'Your partner'} completed a session`,
            description: event.duration ? `+${event.duration} minutes added to your shared progress.` : '',
            tone: 'mint',
            sound: 'partner',
            browser: true,
            soundEnabled,
            notificationsEnabled,
          });
          refreshDailyStats();
        } else if (event.type === 'partner_joined_shared') {
          notify({
            title: `${event.displayName || 'Your partner'} joined the shared timer`,
            description: 'Studying together in parallel.',
            tone: 'lavender',
            sound: 'partner',
            soundEnabled,
            notificationsEnabled,
          });
        } else if (event.type === 'daily_goal') {
          notify({
            title: 'Daily focus goal achieved',
            description: event.message || 'You both made today count.',
            tone: 'mint',
            sound: 'goal',
            browser: true,
            soundEnabled,
            notificationsEnabled,
          });
        }
      },
      onStatusChange: (isSubscribed) => {
        if (!cancelled) setRealtimeReady(isSubscribed);
      },
    });

    channelRef.current = channel;

    return () => {
      cancelled = true;
      if (channel) {
        removeRoomChannel(channel);
      }
      channelRef.current = null;
      setRealtimeReady(false);
    };
  }, [activeRoomId, user, notify, refreshRoom, refreshDailyStats]);

  const partnerUid = useMemo(() => {
    if (!room?.members || !user) return null;
    return room.members.find((id) => id !== user.uid) || null;
  }, [room?.members, user]);

  const currentMember = useMemo(() => {
    if (!user) return null;
    return {
      uid: user.uid,
      displayName: profile?.displayName || user.displayName || 'You',
      email: profile?.email || user.email || '',
      photoURL: profile?.photoURL || '',
      avatarColor: profile?.avatarColor || '#B8D4EA',
    };
  }, [user, profile]);

  const partnerMember = useMemo(() => {
    if (!partnerUid || !room?.memberProfiles?.[partnerUid]) return null;
    return room.memberProfiles[partnerUid];
  }, [partnerUid, room?.memberProfiles]);

  const statsSummary = useMemo(() => {
    return summarizeDailyStats(dailyStats, user?.uid, partnerUid);
  }, [dailyStats, user?.uid, partnerUid]);

  const applyLocalStatsIncrement = useCallback(
    ({ userId, minutes, dateKey = getLocalDateKey() }) => {
      if (!activeRoomId || !userId || !minutes) return;
      setDailyStats((prev) => {
        const docId = `${activeRoomId}_${userId}_${dateKey}`;
        const idx = prev.findIndex((r) => r.id === docId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            focusMinutes: (updated[idx].focusMinutes || 0) + minutes,
            completedSessions: (updated[idx].completedSessions || 0) + 1,
            updatedAt: Date.now(),
          };
          return updated;
        }
        return [
          {
            id: docId,
            roomId: activeRoomId,
            userId,
            date: dateKey,
            focusMinutes: minutes,
            completedSessions: 1,
            updatedAt: Date.now(),
          },
          ...prev,
        ];
      });
    },
    [activeRoomId]
  );

  const createRoom = useCallback(async () => {
    if (!user) throw new Error('Please sign in first.');
    const created = await createPrivateRoom();
    setRoom(created);
    setProfileRoomId(created.id);
    return created;
  }, [user, setProfileRoomId]);

  const joinRoom = useCallback(
    async (code) => {
      if (!user) throw new Error('Please sign in first.');
      const joined = await joinPrivateRoomByCode(code);
      setRoom(joined);
      setProfileRoomId(joined.id);
      return joined;
    },
    [user, setProfileRoomId]
  );

  const leaveRoom = useCallback(async () => {
    if (!user || !activeRoomId) return;
    if (channelRef.current) {
      await removeRoomChannel(channelRef.current);
      channelRef.current = null;
    }
    await leavePrivateRoom(activeRoomId);
    setProfileRoomId(null);
    setRoom(null);
    setPresence({});
    setSharedTimer(null);
    setRealtimeReady(false);
    setDailyStats([]);
  }, [user, activeRoomId, setProfileRoomId]);

  const saveRoomSettings = useCallback(
    async (settingsUpdates) => {
      if (!activeRoomId) return;
      await updateRoomSettings(activeRoomId, settingsUpdates);
      setRoom((prev) =>
        prev
          ? {
              ...prev,
              settings: { ...prev.settings, ...settingsUpdates },
            }
          : prev
      );
    },
    [activeRoomId]
  );

  // Realtime helper APIs for timer & drawing board
  const updatePresence = useCallback(async (presenceData) => {
    await trackChannelPresence(channelRef.current, presenceData);
  }, []);

  const syncSharedTimer = useCallback(
    async (nextSharedState) => {
      setSharedTimer(nextSharedState);
      broadcastChannelEvent(channelRef.current, 'timer:sync', nextSharedState);
      if (activeRoomId) {
        try {
          await saveSharedTimerToDb(activeRoomId, nextSharedState);
        } catch (err) {
          console.warn('Could not persist shared timer:', err);
        }
      }
    },
    [activeRoomId]
  );

  const publishEvent = useCallback(
    async (event) => {
      if (!user) return;
      await broadcastChannelEvent(channelRef.current, 'event:notify', {
        uid: user.uid,
        displayName: profile?.displayName || user.displayName || 'Partner',
        ...event,
      });
    },
    [user, profile?.displayName]
  );

  const registerBoardHandlers = useCallback((handlers) => {
    boardHandlersRef.current = handlers;
  }, []);

  const broadcastBoardStroke = useCallback((stroke) => {
    broadcastChannelEvent(channelRef.current, 'board:stroke', stroke);
  }, []);

  const broadcastBoardUndo = useCallback((strokeId) => {
    broadcastChannelEvent(channelRef.current, 'board:undo', { strokeId });
  }, []);

  const broadcastBoardClear = useCallback(() => {
    broadcastChannelEvent(channelRef.current, 'board:clear', {});
  }, []);

  const value = {
    room,
    roomId: activeRoomId,
    roomLoading,
    roomError,
    realtimeReady,
    presence,
    sharedTimer,
    serverTimeOffset: 0,
    partnerUid,
    currentMember,
    partnerMember,
    dailyStats,
    statsSummary,
    statsLoading,
    dailyGoalMinutes: room?.settings?.dailyGoalMinutes || profile?.dailyGoalMinutes || 180,
    createRoom,
    joinRoom,
    leaveRoom,
    refreshRoom,
    saveRoomSettings,
    refreshDailyStats,
    applyLocalStatsIncrement,
    updatePresence,
    syncSharedTimer,
    publishEvent,
    registerBoardHandlers,
    broadcastBoardStroke,
    broadcastBoardUndo,
    broadcastBoardClear,
    weekKeys: getLastNDaysKeys(7),
  };

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}
