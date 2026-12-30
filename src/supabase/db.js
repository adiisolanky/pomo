import { supabase, isSupabaseConfigured } from './config';
import { getLocalDateKey } from '../utils/dateUtils';
import { DEFAULT_TIMER_SETTINGS } from '../utils/timerUtils';

function assertDb() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
}

export const AVATAR_PALETTE = [
  '#B8D4EA', // powder blue
  '#9EC3E2', // soft sky
  '#B7DAE0', // mist teal
  '#C5D5EA', // pale periwinkle
  '#D4E2EE', // ice slate
  '#D8E8E4', // pale sage
];

export function pickAvatarColor(seed = '') {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

// Convert snake_case DB rows to clean camelCase app objects
export function mapProfileRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    displayName: row.display_name || 'Student',
    email: row.email || '',
    photoURL: row.photo_url || '',
    avatarColor: row.avatar_color || pickAvatarColor(row.id),
    roomId: row.room_id || null,
    dailyGoalMinutes: row.daily_goal_minutes ?? 180,
    preferences: {
      focusMinutes: row.focus_minutes ?? DEFAULT_TIMER_SETTINGS.focusMinutes,
      shortBreakMinutes: row.short_break_minutes ?? DEFAULT_TIMER_SETTINGS.shortBreakMinutes,
      longBreakMinutes: row.long_break_minutes ?? DEFAULT_TIMER_SETTINGS.longBreakMinutes,
      soundEnabled: row.sound_enabled ?? true,
      notificationsEnabled: row.notifications_enabled ?? false,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapRoomRow(row, memberRows = []) {
  if (!row) return null;
  const members = memberRows.map((m) => m.id || m.user_id);
  const memberProfiles = {};
  for (const m of memberRows) {
    const uid = m.id || m.user_id;
    memberProfiles[uid] = {
      uid,
      displayName: m.display_name || m.displayName || 'Student',
      email: m.email || '',
      photoURL: m.photo_url || m.photoURL || '',
      avatarColor: m.avatar_color || m.avatarColor || pickAvatarColor(uid),
    };
  }
  return {
    id: row.id,
    inviteCode: row.invite_code,
    createdBy: row.created_by,
    createdAt: row.created_at,
    members,
    memberProfiles,
    sharedTimer: row.shared_timer || null,
    settings: {
      dailyGoalMinutes: row.daily_goal_minutes ?? 180,
      focusMinutes: row.focus_minutes ?? DEFAULT_TIMER_SETTINGS.focusMinutes,
      shortBreakMinutes: row.short_break_minutes ?? DEFAULT_TIMER_SETTINGS.shortBreakMinutes,
      longBreakMinutes: row.long_break_minutes ?? DEFAULT_TIMER_SETTINGS.longBreakMinutes,
    },
  };
}

function mapSessionRow(row) {
  return {
    id: row.id,
    roomId: row.room_id,
    userId: row.user_id,
    duration: row.duration,
    plannedDuration: row.planned_duration,
    startedAt: Number(row.started_at),
    completedAt: Number(row.completed_at),
    date: row.date,
    status: row.status,
    sessionType: row.session_type,
    mode: row.mode,
  };
}

function mapDailyStatsRow(row) {
  return {
    id: row.id,
    roomId: row.room_id,
    userId: row.user_id,
    date: row.date,
    focusMinutes: Number(row.focus_minutes) || 0,
    completedSessions: Number(row.completed_sessions) || 0,
    updatedAt: Number(row.updated_at) || 0,
  };
}

export async function ensureUserProfile(authUser, extra = {}) {
  assertDb();
  const { data: existing, error: fetchErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (existing) return mapProfileRow(existing);

  const displayName =
    extra.displayName?.trim() ||
    authUser.user_metadata?.display_name ||
    authUser.email?.split('@')[0] ||
    'Student';

  const insertPayload = {
    id: authUser.id,
    display_name: displayName,
    email: authUser.email || '',
    avatar_color: pickAvatarColor(authUser.id),
  };

  const { data: created, error: insertErr } = await supabase
    .from('profiles')
    .upsert(insertPayload, { onConflict: 'id' })
    .select('*')
    .single();

  if (insertErr) throw insertErr;
  return mapProfileRow(created);
}

export async function updateUserProfileDoc(userId, updates) {
  assertDb();
  const payload = { updated_at: new Date().toISOString() };
  if (updates.displayName !== undefined) payload.display_name = updates.displayName;
  if (updates.photoURL !== undefined) payload.photo_url = updates.photoURL;
  if (updates.avatarColor !== undefined) payload.avatar_color = updates.avatarColor;
  if (updates.dailyGoalMinutes !== undefined) payload.daily_goal_minutes = updates.dailyGoalMinutes;
  if (updates.preferences) {
    if (updates.preferences.focusMinutes !== undefined) {
      payload.focus_minutes = updates.preferences.focusMinutes;
    }
    if (updates.preferences.shortBreakMinutes !== undefined) {
      payload.short_break_minutes = updates.preferences.shortBreakMinutes;
    }
    if (updates.preferences.longBreakMinutes !== undefined) {
      payload.long_break_minutes = updates.preferences.longBreakMinutes;
    }
    if (updates.preferences.soundEnabled !== undefined) {
      payload.sound_enabled = updates.preferences.soundEnabled;
    }
    if (updates.preferences.notificationsEnabled !== undefined) {
      payload.notifications_enabled = updates.preferences.notificationsEnabled;
    }
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return mapProfileRow(data);
}

export async function fetchRoomWithMembers(roomId) {
  assertDb();
  const { data: roomRow, error: roomErr } = await supabase
    .from('rooms')
    .select('*')
    .eq('id', roomId)
    .maybeSingle();

  if (roomErr) throw roomErr;
  if (!roomRow) return null;

  const { data: memberRows, error: memErr } = await supabase
    .from('room_members')
    .select('user_id, role, joined_at')
    .eq('room_id', roomId);

  if (memErr) throw memErr;

  const uids = (memberRows || []).map((m) => m.user_id);
  let profileRows = [];
  if (uids.length > 0) {
    const { data: pRows, error: pErr } = await supabase
      .from('profiles')
      .select('id, display_name, email, photo_url, avatar_color')
      .in('id', uids);
    if (pErr) throw pErr;
    profileRows = pRows || [];
  }

  return mapRoomRow(roomRow, profileRows);
}

export async function createPrivateRoom() {
  assertDb();
  const { data: roomRow, error } = await supabase.rpc('create_private_room');
  if (error) throw error;
  return fetchRoomWithMembers(roomRow.id);
}

export async function joinPrivateRoomByCode(rawCode) {
  assertDb();
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code || code.length < 4) {
    throw new Error('Please enter a valid invitation code.');
  }
  const { data: roomRow, error } = await supabase.rpc('join_private_room', {
    p_invite_code: code,
  });
  if (error) throw error;
  return fetchRoomWithMembers(roomRow.id);
}

export async function leavePrivateRoom(roomId) {
  assertDb();
  const { error } = await supabase.rpc('leave_private_room', {
    p_room_id: roomId,
  });
  if (error) throw error;
}

export async function updateRoomSettings(roomId, settingsUpdates) {
  assertDb();
  const payload = { updated_at: new Date().toISOString() };
  if (settingsUpdates.dailyGoalMinutes !== undefined) {
    payload.daily_goal_minutes = settingsUpdates.dailyGoalMinutes;
  }
  if (settingsUpdates.focusMinutes !== undefined) {
    payload.focus_minutes = settingsUpdates.focusMinutes;
  }
  if (settingsUpdates.shortBreakMinutes !== undefined) {
    payload.short_break_minutes = settingsUpdates.shortBreakMinutes;
  }
  if (settingsUpdates.longBreakMinutes !== undefined) {
    payload.long_break_minutes = settingsUpdates.longBreakMinutes;
  }

  const { error } = await supabase.from('rooms').update(payload).eq('id', roomId);
  if (error) throw error;
}

export async function saveSharedTimerToDb(roomId, sharedTimerState) {
  assertDb();
  const { error } = await supabase
    .from('rooms')
    .update({
      shared_timer: sharedTimerState,
      updated_at: new Date().toISOString(),
    })
    .eq('id', roomId);
  if (error) throw error;
}

/**
 * Atomic, duplicate-protected session recording via Postgres RPC.
 */
export async function recordStudySession({
  sessionId,
  roomId,
  durationMinutes,
  plannedDurationMinutes,
  startedAt,
  completedAt = Date.now(),
  status = 'completed',
  sessionType = 'focus',
  mode = 'independent',
}) {
  assertDb();
  if (!sessionId || !roomId) {
    return { recorded: false, duplicate: false };
  }

  const safeId = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const dateKey = getLocalDateKey(new Date(completedAt));

  const { data, error } = await supabase.rpc('record_study_session', {
    p_session_id: safeId,
    p_room_id: roomId,
    p_duration: Math.max(0, Math.min(480, Math.round(durationMinutes))),
    p_planned_duration: Math.max(
      0,
      Math.min(480, Math.round(plannedDurationMinutes || durationMinutes))
    ),
    p_started_at: Math.round(startedAt || completedAt),
    p_completed_at: Math.round(completedAt),
    p_date: dateKey,
    p_status: status,
    p_session_type: sessionType,
    p_mode: mode,
  });

  if (error) throw error;
  return data || { recorded: false, duplicate: false, dateKey };
}

export async function fetchRoomDailyStats(roomId, startDateKey = null) {
  assertDb();
  if (!roomId) return [];
  let q = supabase
    .from('daily_stats')
    .select('*')
    .eq('room_id', roomId)
    .order('date', { ascending: false });

  if (startDateKey) {
    q = q.gte('date', startDateKey);
  }

  const { data, error } = await q;
  if (error) throw error;
  return (data || []).map(mapDailyStatsRow);
}

export async function fetchRoomSessions(roomId, { startMs = null, maxResults = 300 } = {}) {
  assertDb();
  if (!roomId) return [];
  let q = supabase
    .from('sessions')
    .select('*')
    .eq('room_id', roomId)
    .order('started_at', { ascending: false })
    .limit(maxResults);

  if (startMs !== null) {
    q = q.gte('started_at', Math.round(startMs));
  }

  const { data, error } = await q;
  if (error) throw error;
  return (data || []).map(mapSessionRow);
}

/**
 * Drawing board persistence (only called when a stroke finishes — live frames use Realtime Broadcast!).
 */
export async function fetchBoardStrokes(roomId, maxStrokes = 250) {
  assertDb();
  if (!roomId) return {};
  const { data, error } = await supabase
    .from('board_strokes')
    .select('*')
    .eq('room_id', roomId)
    .order('created_at', { ascending: true })
    .limit(maxStrokes);

  if (error) throw error;
  const map = {};
  for (const row of data || []) {
    map[row.id] = {
      id: row.id,
      uid: row.uid,
      tool: row.tool,
      color: row.color,
      size: Number(row.size),
      points: row.points || [],
      createdAt: Number(row.created_at),
    };
  }
  return map;
}

export async function persistBoardStroke(roomId, stroke) {
  assertDb();
  const { error } = await supabase.from('board_strokes').upsert(
    {
      id: stroke.id,
      room_id: roomId,
      uid: stroke.uid,
      tool: stroke.tool,
      color: stroke.color,
      size: stroke.size,
      points: stroke.points,
      created_at: stroke.createdAt,
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function deletePersistedBoardStroke(roomId, strokeId) {
  assertDb();
  const { error } = await supabase
    .from('board_strokes')
    .delete()
    .eq('room_id', roomId)
    .eq('id', strokeId);
  if (error) throw error;
}

export async function clearPersistedBoardStrokes(roomId) {
  assertDb();
  const { error } = await supabase.from('board_strokes').delete().eq('room_id', roomId);
  if (error) throw error;
}
