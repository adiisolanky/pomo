import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, CheckCircle2, Target, Flame, Award, ChevronRight } from 'lucide-react';
import CircularTimer from '../components/CircularTimer';
import UserStatus from '../components/UserStatus';
import StatCard from '../components/StatCard';
import TimerSettingsModal from '../components/TimerSettingsModal';
import DrawingBoard from '../components/DrawingBoard';
import { useAuth } from '../hooks/useAuth';
import { useRoom } from '../hooks/useRoom';
import { useTimer } from '../hooks/useTimer';
import { useNotification } from '../context/NotificationContext';
import { formatMinutesHuman, getGreeting } from '../utils/dateUtils';
import { computeMilestones } from '../utils/analyticsUtils';

export default function Dashboard() {
  const { profile, saveProfileUpdates } = useAuth();
  const {
    room,
    presence,
    currentMember,
    partnerMember,
    statsSummary,
    dailyGoalMinutes,
    saveRoomSettings,
    serverTimeOffset,
  } = useRoom();
  const { notify } = useNotification();
  const timer = useTimer();

  const [settingsOpen, setSettingsOpen] = useState(false);

  const firstName = (currentMember?.displayName || profile?.displayName || 'there').split(' ')[0];
  const goalPct = dailyGoalMinutes > 0
    ? Math.min(100, Math.round((statsSummary.todayUserMinutes / dailyGoalMinutes) * 100))
    : 0;

  const milestones = computeMilestones(statsSummary.combinedTotalMinutes);
  const nextMilestone = milestones.find((m) => !m.unlocked) || milestones[milestones.length - 1];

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
      title: 'Timer settings saved',
      description: `${values.focusMinutes}m focus • ${values.shortBreakMinutes}m short • ${values.longBreakMinutes}m long`,
      tone: 'lavender',
    });
  };

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <div className="page-eyebrow">{getGreeting()}, {firstName}</div>
          <h1 className="page-title">Ready to make today count?</h1>
          <p className="page-subtitle">
            {partnerMember
              ? `Sharing a private room with ${partnerMember.displayName}.`
              : 'Your private study room is open and ready for your partner.'}
          </p>
        </div>

        <Link to="/analytics" className="btn btn-secondary btn-sm">
          <span>View analytics</span>
          <ChevronRight size={14} />
        </Link>
      </div>

      <section className="stats-grid" aria-label="Today's study overview">
        <StatCard
          label="Today's focus"
          value={formatMinutesHuman(statsSummary.todayUserMinutes)}
          subtitle={
            partnerMember
              ? `${formatMinutesHuman(statsSummary.todayCombinedMinutes)} combined today`
              : 'Personal focus time'
          }
          icon={Clock}
          tone="lavender"
        />

        <StatCard
          label="Completed sessions"
          value={statsSummary.todayUserSessions}
          subtitle={
            partnerMember
              ? `${statsSummary.todayCombinedSessions} combined today`
              : 'Focus blocks finished'
          }
          icon={CheckCircle2}
          tone="pink"
        />

        <StatCard
          label="Daily focus goal"
          value={`${goalPct}%`}
          subtitle={`${formatMinutesHuman(statsSummary.todayUserMinutes)} of ${formatMinutesHuman(dailyGoalMinutes)}`}
          icon={Target}
          tone="mint"
        >
          <div className="progress-track" style={{ marginTop: 2 }}>
            <div
              className={`progress-fill ${goalPct >= 100 ? 'mint' : ''}`}
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </StatCard>

        <StatCard
          label="Current streak"
          value={`${statsSummary.userStreak}d`}
          subtitle={
            partnerMember
              ? `${statsSummary.sharedStreak}d shared streak`
              : 'Consecutive study days'
          }
          icon={Flame}
          tone="amber"
        />
      </section>

      <div className="dashboard-grid">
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

        <div className="dashboard-side">
          <UserStatus
            currentMember={currentMember}
            partnerMember={partnerMember}
            presence={presence}
            inviteCode={room?.inviteCode}
            serverTimeOffset={serverTimeOffset}
          />

          <div className="card">
            <div className="section-heading">
              <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Award size={16} color="#B8A5FF" />
                <span>Shared milestone</span>
              </h3>
              <Link to="/analytics" className="auth-link" style={{ fontSize: 12.5 }}>
                All milestones
              </Link>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{nextMilestone.title}</span>
                <span className="mono" style={{ fontSize: 13, color: 'var(--accent-lavender)' }}>
                  {statsSummary.combinedTotalHours.toFixed(1)} / {nextMilestone.hours}h
                </span>
              </div>
              <div className="progress-track">
                <div
                  className={`progress-fill ${nextMilestone.unlocked ? 'mint' : 'pink'}`}
                  style={{ width: `${nextMilestone.progressPct}%` }}
                />
              </div>
              <span className="field-hint">{nextMilestone.description}</span>
            </div>
          </div>
        </div>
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
