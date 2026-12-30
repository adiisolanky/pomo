import { Play, Pause, RotateCcw, SkipForward, SlidersHorizontal, Users, User } from 'lucide-react';
import Avatar from './Avatar';
import { TIMER_TYPES, TIMER_TYPE_META, formatCountdown } from '../utils/timerUtils';

const RING_SIZE = 300;
const STROKE_WIDTH = 10;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function CircularTimer({
  timerMode,
  state,
  remainingMs,
  progressRatio,
  sharedParticipants,
  onSwitchMode,
  onSelectType,
  onStartOrResume,
  onPause,
  onReset,
  onSkip,
  onOpenSettings,
}) {
  const isRunning = state.status === 'running';
  const isPaused = state.status === 'paused';
  const meta = TIMER_TYPE_META[state.sessionType] || TIMER_TYPE_META.focus;
  const dashOffset = CIRCUMFERENCE * (1 - progressRatio);
  const completedInCycle = (state.completedCount || 0) % 4;
  const filledDots = completedInCycle === 0 && (state.completedCount || 0) > 0 && state.sessionType === TIMER_TYPES.LONG_BREAK
    ? 4
    : completedInCycle;

  const participantList = Object.entries(sharedParticipants || {});

  const toneClass =
    state.sessionType === TIMER_TYPES.SHORT_BREAK
      ? 'pink'
      : state.sessionType === TIMER_TYPES.LONG_BREAK
      ? 'mint'
      : '';

  return (
    <section className="timer-card" aria-label="Pomodoro timer">
      <div className="timer-top-bar">
        <div className="segmented" role="tablist" aria-label="Timer sync mode">
          <button
            type="button"
            role="tab"
            aria-selected={timerMode === 'independent'}
            className={`segmented-btn ${timerMode === 'independent' ? 'active' : ''}`}
            onClick={() => onSwitchMode('independent')}
          >
            <User size={13} />
            <span>Independent</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={timerMode === 'shared'}
            className={`segmented-btn ${timerMode === 'shared' ? 'active' : ''}`}
            onClick={() => onSwitchMode('shared')}
          >
            <Users size={13} />
            <span>Shared</span>
          </button>
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onOpenSettings}
          aria-label="Timer settings"
        >
          <SlidersHorizontal size={14} />
          <span>Customize</span>
        </button>
      </div>

      <div className="timer-mode-tabs" role="tablist" aria-label="Session type">
        {[TIMER_TYPES.FOCUS, TIMER_TYPES.SHORT_BREAK, TIMER_TYPES.LONG_BREAK].map((type) => (
          <button
            key={type}
            type="button"
            role="tab"
            aria-selected={state.sessionType === type}
            className={`timer-mode-tab ${state.sessionType === type ? 'active' : ''}`}
            disabled={isRunning}
            onClick={() => onSelectType(type)}
          >
            {TIMER_TYPE_META[type].label}
          </button>
        ))}
      </div>

      <div className="timer-ring-container">
        <svg className="timer-svg" viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} aria-hidden="true">
          <circle
            className="timer-track"
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RADIUS}
            strokeWidth={STROKE_WIDTH}
          />
          <circle
            className="timer-progress"
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RADIUS}
            strokeWidth={STROKE_WIDTH}
            stroke={meta.color}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
          />
        </svg>

        <div className="timer-center">
          <span className="timer-session-label" style={{ color: meta.color }}>
            {meta.label}
          </span>
          <div className="timer-digits" aria-live="off">
            {formatCountdown(remainingMs)}
          </div>
          <div className="timer-subtext">
            {timerMode === 'shared' ? 'Shared countdown' : isPaused ? 'Paused' : isRunning ? 'In progress' : 'Ready'}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        <div className="pomodoro-dots" aria-label={`${state.completedCount || 0} completed focus sessions`}>
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`pomo-dot ${idx < filledDots ? `filled ${state.sessionType === TIMER_TYPES.SHORT_BREAK ? 'pink' : ''}` : ''}`}
            />
          ))}
        </div>
        <span className="field-hint tabular">
          {state.completedCount || 0} completed session{(state.completedCount || 0) === 1 ? '' : 's'}
        </span>
      </div>

      <div className="timer-controls">
        <button
          type="button"
          className="timer-secondary-btn"
          onClick={onReset}
          title="Reset timer"
          aria-label="Reset timer"
        >
          <RotateCcw size={17} />
        </button>

        <button
          type="button"
          className={`timer-primary-btn ${toneClass}`}
          onClick={isRunning ? onPause : onStartOrResume}
        >
          {isRunning ? (
            <>
              <Pause size={18} fill="currentColor" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play size={18} fill="currentColor" />
              <span>{isPaused ? 'Resume' : 'Start'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          className="timer-secondary-btn"
          onClick={onSkip}
          title="Skip to next session"
          aria-label="Skip session"
        >
          <SkipForward size={17} />
        </button>
      </div>

      {timerMode === 'shared' && (
        <div className="shared-participants-bar">
          <div className="shared-avatars">
            <Users size={14} color="#B8A5FF" />
            <span>
              {participantList.length > 0
                ? `${participantList.length} in shared session`
                : 'Start to sync with your partner'}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {participantList.map(([uid, info]) => (
              <div key={uid} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Avatar
                  name={info?.displayName || 'User'}
                  color={info?.avatarColor || '#F4B8CC'}
                  size="sm"
                />
                <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  {info?.displayName}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
