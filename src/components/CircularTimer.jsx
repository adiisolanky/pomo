import { Play, Pause, RotateCcw, SkipForward, SlidersHorizontal, Users } from 'lucide-react';
import { TIMER_TYPES, TIMER_TYPE_META, formatCountdown } from '../utils/timerUtils';

const RING_SIZE = 288;
const STROKE_WIDTH = 6;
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
  const filledDots =
    completedInCycle === 0 && (state.completedCount || 0) > 0 && state.sessionType === TIMER_TYPES.LONG_BREAK
      ? 4
      : completedInCycle;

  const participantCount = Object.keys(sharedParticipants || {}).length;

  return (
    <section className="timer-stage" aria-label="Pomodoro timer">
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
            {TIMER_TYPE_META[type].shortLabel}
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
          <div className="timer-digits" aria-live="off">
            {formatCountdown(remainingMs)}
          </div>
          <div className="pomodoro-dots" aria-label={`${state.completedCount || 0} completed sessions`}>
            {[0, 1, 2, 3].map((idx) => (
              <span key={idx} className={`pomo-dot ${idx < filledDots ? 'filled' : ''}`} />
            ))}
          </div>
        </div>
      </div>

      <div className="timer-controls">
        <button
          type="button"
          className="timer-secondary-btn"
          onClick={onReset}
          title="Reset"
          aria-label="Reset timer"
        >
          <RotateCcw size={16} />
        </button>

        <button
          type="button"
          className="timer-primary-btn"
          onClick={isRunning ? onPause : onStartOrResume}
        >
          {isRunning ? (
            <>
              <Pause size={16} fill="currentColor" />
              <span>Ruko</span>
            </>
          ) : (
            <>
              <Play size={16} fill="currentColor" />
              <span>{isPaused ? 'Phir shuru' : 'Shuru'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          className="timer-secondary-btn"
          onClick={onSkip}
          title="Skip"
          aria-label="Skip session"
        >
          <SkipForward size={16} />
        </button>
      </div>

      <div className="timer-meta-row">
        <button
          type="button"
          className={`timer-text-btn ${timerMode === 'shared' ? 'active' : ''}`}
          onClick={() => onSwitchMode(timerMode === 'shared' ? 'independent' : 'shared')}
          title="Toggle independent or shared countdown"
        >
          <Users size={13} />
          <span>
            {timerMode === 'shared'
              ? participantCount > 1
                ? `Saath (${participantCount})`
                : 'Saath mein'
              : 'Akela'}
          </span>
        </button>

        <button
          type="button"
          className="timer-text-btn"
          onClick={onOpenSettings}
          title="Customize timer durations"
        >
          <SlidersHorizontal size={13} />
          <span>Settings</span>
        </button>
      </div>
    </section>
  );
}
