import { supabase, isSupabaseConfigured } from './config';

/**
 * Flattens Supabase Realtime presenceState ({ key: [meta1, meta2] })
 * into a clean { [uid]: latestPresenceMeta } map matching our UI.
 */
function flattenPresenceState(rawState = {}) {
  const result = {};
  for (const [key, metas] of Object.entries(rawState)) {
    if (!Array.isArray(metas) || metas.length === 0) continue;
    // Prefer the most recently updated entry if multiple tabs are open
    const latest = metas.reduce((best, curr) =>
      (curr.lastSeen || 0) >= (best.lastSeen || 0) ? curr : best
    );
    result[key] = latest;
  }
  return result;
}

/**
 * Creates a single multiplexed Supabase Realtime channel per private room.
 * Handles:
 *  - Presence (live user status, automatic disconnect cleanup)
 *  - Broadcast (shared timer sync, live batched drawing strokes, partner events)
 *  - Postgres Changes on room_members & profiles (instant partner join/leave/rename)
 *
 * Uses zero per-second database writes — ideal for Supabase Free Tier!
 */
export function createRoomChannel({
  roomId,
  userId,
  onPresenceChange,
  onSharedTimerSync,
  onBoardStroke,
  onBoardUndo,
  onBoardClear,
  onEvent,
  onMembershipChange,
  onStatusChange,
}) {
  if (!isSupabaseConfigured || !supabase || !roomId || !userId) {
    return null;
  }

  const channel = supabase.channel(`room:${roomId}`, {
    config: {
      presence: { key: userId },
      broadcast: { self: false },
    },
  });

  channel
    .on('presence', { event: 'sync' }, () => {
      onPresenceChange?.(flattenPresenceState(channel.presenceState()));
    })
    .on('presence', { event: 'join' }, () => {
      onPresenceChange?.(flattenPresenceState(channel.presenceState()));
    })
    .on('presence', { event: 'leave' }, () => {
      onPresenceChange?.(flattenPresenceState(channel.presenceState()));
    })
    .on('broadcast', { event: 'timer:sync' }, ({ payload }) => {
      if (payload) onSharedTimerSync?.(payload);
    })
    .on('broadcast', { event: 'board:stroke' }, ({ payload }) => {
      if (payload) onBoardStroke?.(payload);
    })
    .on('broadcast', { event: 'board:undo' }, ({ payload }) => {
      if (payload?.strokeId) onBoardUndo?.(payload.strokeId);
    })
    .on('broadcast', { event: 'board:clear' }, () => {
      onBoardClear?.();
    })
    .on('broadcast', { event: 'event:notify' }, ({ payload }) => {
      if (payload) onEvent?.(payload);
    })
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'room_members',
        filter: `room_id=eq.${roomId}`,
      },
      () => {
        onMembershipChange?.();
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'rooms',
        filter: `id=eq.${roomId}`,
      },
      () => {
        onMembershipChange?.();
      }
    );

  channel.subscribe((status) => {
    onStatusChange?.(status === 'SUBSCRIBED', status);
  });

  return channel;
}

export async function removeRoomChannel(channel) {
  if (!channel || !supabase) return;
  try {
    await channel.untrack();
  } catch {
    // Ignore untrack failures during disconnect
  }
  await supabase.removeChannel(channel);
}

export async function trackChannelPresence(channel, presenceData) {
  if (!channel) return;
  try {
    await channel.track({
      ...presenceData,
      lastSeen: Date.now(),
    });
  } catch (err) {
    console.warn('Presence track failed:', err);
  }
}

export async function broadcastChannelEvent(channel, event, payload) {
  if (!channel) return;
  try {
    await channel.send({
      type: 'broadcast',
      event,
      payload,
    });
  } catch (err) {
    console.warn(`Broadcast ${event} failed:`, err);
  }
}
