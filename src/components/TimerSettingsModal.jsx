import { useEffect, useState } from 'react';
import Modal from './Modal';
import { DEFAULT_TIMER_SETTINGS } from '../utils/timerUtils';

export default function TimerSettingsModal({ open, onClose, currentSettings, dailyGoalMinutes, onSave }) {
  const [focusMinutes, setFocusMinutes] = useState(currentSettings.focusMinutes);
  const [shortBreakMinutes, setShortBreakMinutes] = useState(currentSettings.shortBreakMinutes);
  const [longBreakMinutes, setLongBreakMinutes] = useState(currentSettings.longBreakMinutes);
  const [goalMinutes, setGoalMinutes] = useState(dailyGoalMinutes || 180);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setFocusMinutes(currentSettings.focusMinutes ?? DEFAULT_TIMER_SETTINGS.focusMinutes);
      setShortBreakMinutes(currentSettings.shortBreakMinutes ?? DEFAULT_TIMER_SETTINGS.shortBreakMinutes);
      setLongBreakMinutes(currentSettings.longBreakMinutes ?? DEFAULT_TIMER_SETTINGS.longBreakMinutes);
      setGoalMinutes(dailyGoalMinutes || 180);
      setError('');
    }
  }, [open, currentSettings, dailyGoalMinutes]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const f = Math.round(Number(focusMinutes));
    const s = Math.round(Number(shortBreakMinutes));
    const l = Math.round(Number(longBreakMinutes));
    const g = Math.round(Number(goalMinutes));

    if (f < 1 || f > 180 || s < 1 || s > 60 || l < 1 || l > 90) {
      setError('Please choose valid durations (Focus 1–180m, Short 1–60m, Long 1–90m).');
      return;
    }
    if (g < 15 || g > 960) {
      setError('Daily focus goal must be between 15 and 960 minutes.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        focusMinutes: f,
        shortBreakMinutes: s,
        longBreakMinutes: l,
        dailyGoalMinutes: g,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Timer & goal settings"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="timer-settings-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </>
      }
    >
      <form id="timer-settings-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {error && <div className="alert alert-error">{error}</div>}

        <div className="settings-grid">
          <label className="field">
            <span className="field-label">Focus (min)</span>
            <input
              type="number"
              className="input mono"
              min={1}
              max={180}
              value={focusMinutes}
              onChange={(e) => setFocusMinutes(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Short break</span>
            <input
              type="number"
              className="input mono"
              min={1}
              max={60}
              value={shortBreakMinutes}
              onChange={(e) => setShortBreakMinutes(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Long break</span>
            <input
              type="number"
              className="input mono"
              min={1}
              max={90}
              value={longBreakMinutes}
              onChange={(e) => setLongBreakMinutes(e.target.value)}
            />
          </label>
        </div>

        <label className="field">
          <span className="field-label">Daily focus goal (minutes)</span>
          <input
            type="number"
            className="input mono"
            min={15}
            max={960}
            step={15}
            value={goalMinutes}
            onChange={(e) => setGoalMinutes(e.target.value)}
          />
          <span className="field-hint">
            Quick presets: 120 min (2h), 180 min (3h), 240 min (4h). Long break triggers after 4 completed focus sessions.
          </span>
        </label>
      </form>
    </Modal>
  );
}
