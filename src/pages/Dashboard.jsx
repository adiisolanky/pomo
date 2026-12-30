import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import CircularTimer from '../components/CircularTimer';
import TimerSettingsModal from '../components/TimerSettingsModal';
import DrawingBoard from '../components/DrawingBoard';
import { useAuth } from '../hooks/useAuth';
import { useRoom } from '../hooks/useRoom';
import { useTimer } from '../hooks/useTimer';
import { useNotification } from '../context/NotificationContext';

const STATUS_LABELS = {
  focusing: 'padhai pe',
  break: 'break pe',
  idle: 'idhar hai',
  offline: 'offline',
};

function resolveStatus(entry) {
  if (!entry || entry.status === 'offline') return 'offline';
  if ((entry.status === 'focusing' || entry.status === 'break') && typeof entry.endsAt === 'number' && entry.endsAt <= Date.now()) {
    return 'idle';
  }
  return entry.status || 'idle';
}

export default function Dashboard() {
  const { profile, saveProfileUpdates } = useAuth();
  const {
    room,
    presence,
    currentMember,
    partnerMember,
    dailyGoalMinutes,
    saveRoomSettings,
  } = useRoom();
  const { notify } = useNotification();
  const timer = useTimer();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const myStatus = resolveStatus(currentMember?.uid ? presence[currentMember.uid] : null);
  const partnerStatus = resolveStatus(partnerMember?.uid ? presence[partnerMember.uid] : null);

  const handleSaveSettings = async (values) => {
    const newPreferences = {
      ...(profile?.preferences || {}),
      focusMinutes: values.focusMinutes,
      shortBreakMinutes: values.shortBreakMinutes,
      longBreakMinutes: values.longBreakMinutes,
    };
    await saveProfileUpdates({
      preferences: newPreferences,
      dailyGoalMinutes: values.dailyGoalMinutes,
    });
    await saveRoomSettings({
      focusMinutes: values.focusMinutes,
      shortBreakMinutes: values.shortBreakMinutes,
      longBreakMinutes: values.longBreakMinutes,
      dailyGoalMinutes: values.dailyGoalMinutes,
    });
    timer.applySettingsUpdate(values);
    notify({
      title: 'Save ho gaya',
      description: `${values.focusMinutes} / ${values.shortBreakMinutes} / ${values.longBreakMinutes} min`,
      tone: 'lavender',
    });
  };

  const handleCopyInvite = async () => {
    if (!room?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(room.inviteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <main className="focus-home">
      <CircularTimer
        timerMode={timer.timerMode}
        state={timer.state}
        remainingMs={timer.remainingMs}
        progressRatio={timer.progressRatio}
        sharedParticipants={timer.sharedParticipants}
        onSwitchMode={timer.switchTimerMode}
        onSelectType={timer.selectSessionType}
        onStartOrResume={timer.startOrResume}
        onPause={timer.pause}
        onReset={timer.reset}
        onSkip={timer.skip}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className="home-presence" aria-label="Room presence">
        <span className="home-presence-item">
          <span className={`home-presence-dot ${myStatus}`} aria-hidden="true" />
          <span>{currentMember?.displayName?.split(' ')[0] || 'You'}</span>
          <span className="muted">· {STATUS_LABELS[myStatus]}</span>
        </span>

        {partnerMember ? (
          <span className="home-presence-item">
            <span className={`home-presence-dot ${partnerStatus}`} aria-hidden="true" />
            <span>{partnerMember.displayName?.split(' ')[0]}</span>
            <span className="muted">· {STATUS_LABELS[partnerStatus]}</span>
          </span>
        ) : (
          room?.inviteCode && (
            <button type="button" className="home-invite-btn" onClick={handleCopyInvite}>
              {copied ? <Check size={12} /> : <Copy size={12} />}
              <span className="mono">{copied ? 'Copy ho gaya' : room.inviteCode}</span>
            </button>
          )
        )}
      </div>

      <TimerSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        currentSettings={timer.settings}
        dailyGoalMinutes={dailyGoalMinutes}
        onSave={handleSaveSettings}
      />

      <DrawingBoard />
    </main>
  );
}
