export const TIMER_TYPES = {
  FOCUS: 'focus',
  SHORT_BREAK: 'shortBreak',
  LONG_BREAK: 'longBreak',
};

export const TIMER_TYPE_META = {
  focus: {
    label: 'Focus',
    shortLabel: 'Focus',
    color: '#B8A5FF',
    bgSoft: 'rgba(184, 165, 255, 0.14)',
    presenceStatus: 'focusing',
  },
  shortBreak: {
    label: 'Short Break',
    shortLabel: 'Short',
    color: '#F4B8CC',
    bgSoft: 'rgba(244, 184, 204, 0.14)',
    presenceStatus: 'break',
  },
  longBreak: {
    label: 'Long Break',
    shortLabel: 'Long',
    color: '#9EE6C8',
    bgSoft: 'rgba(158, 230, 200, 0.14)',
    presenceStatus: 'break',
  },
};

export const DEFAULT_TIMER_SETTINGS = {
  focusMinutes: 50,
  shortBreakMinutes: 10,
  longBreakMinutes: 20,
  longBreakInterval: 4,
};

export function getDurationMs(sessionType, settings = DEFAULT_TIMER_SETTINGS) {
  const safe = { ...DEFAULT_TIMER_SETTINGS, ...settings };
  switch (sessionType) {
    case TIMER_TYPES.SHORT_BREAK:
      return Math.max(1, Number(safe.shortBreakMinutes) || 10) * 60 * 1000;
    case TIMER_TYPES.LONG_BREAK:
      return Math.max(1, Number(safe.longBreakMinutes) || 20) * 60 * 1000;
    case TIMER_TYPES.FOCUS:
    default:
      return Math.max(1, Number(safe.focusMinutes) || 50) * 60 * 1000;
  }
}

export function getNextSessionType(currentType, completedFocusCount, longBreakInterval = 4) {
  if (currentType === TIMER_TYPES.FOCUS) {
    const nextCount = completedFocusCount + 1;
    return nextCount % longBreakInterval === 0
      ? TIMER_TYPES.LONG_BREAK
      : TIMER_TYPES.SHORT_BREAK;
  }
  return TIMER_TYPES.FOCUS;
}

export function formatCountdown(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
      seconds
    ).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function computeRemainingMs({ status, endsAt, remainingMs, durationMs }, nowMs = Date.now()) {
  if (status === 'running' && typeof endsAt === 'number') {
    return Math.max(0, endsAt - nowMs);
  }
  if (typeof remainingMs === 'number') {
    return Math.max(0, remainingMs);
  }
  return Math.max(0, durationMs || 0);
}

export function createIdleTimerState(sessionType = TIMER_TYPES.FOCUS, settings = DEFAULT_TIMER_SETTINGS, completedCount = 0) {
  const durationMs = getDurationMs(sessionType, settings);
  return {
    status: 'idle',
    sessionType,
    durationMs,
    remainingMs: durationMs,
    startedAt: null,
    endsAt: null,
    completedCount,
    sessionId: null,
  };
}
