import { useEffect, useState } from 'react';
import {
  Clock,
  CheckCircle2,
  Calendar,
  Flame,
  Award,
  BarChart3,
  RefreshCw,
} from 'lucide-react';
import StatCard from '../components/StatCard';
import ProgressChart from '../components/ProgressChart';
import { useRoom } from '../hooks/useRoom';
import { computeMilestones } from '../utils/analyticsUtils';
import { formatHoursDecimal, formatMinutesHuman, formatMonthDay } from '../utils/dateUtils';

export default function Analytics() {
  const {
    currentMember,
    partnerMember,
    statsSummary,
    statsLoading,
    dailyGoalMinutes,
    refreshDailyStats,
  } = useRoom();

  const [view, setView] = useState('weekly'); // weekly | monthly

  useEffect(() => {
    refreshDailyStats();
  }, [refreshDailyStats]);

  const milestones = computeMilestones(statsSummary.combinedTotalMinutes);
  const hasAnyData = statsSummary.combinedTotalMinutes > 0;
  const activeSeries = view === 'weekly' ? statsSummary.weekly : statsSummary.monthly;
  const hasViewData = (activeSeries?.totalMinutes || 0) > 0;

  const dailyGoalPct =
    dailyGoalMinutes > 0
      ? Math.min(100, Math.round((statsSummary.todayUserMinutes / dailyGoalMinutes) * 100))
      : 0;

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <div className="page-eyebrow">Progress & Insights</div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-subtitle">
            Real focus data from your private room — no estimates or filler.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="segmented" role="tablist" aria-label="Analytics timeframe">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'weekly'}
              className={`segmented-btn ${view === 'weekly' ? 'active' : ''}`}
              onClick={() => setView('weekly')}
            >
              Weekly
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'monthly'}
              className={`segmented-btn ${view === 'monthly' ? 'active' : ''}`}
              onClick={() => setView('monthly')}
            >
              Monthly
            </button>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={refreshDailyStats}
            disabled={statsLoading}
            title="Refresh analytics"
            aria-label="Refresh analytics"
          >
            <RefreshCw size={15} className={statsLoading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {/* Combined Lifetime Stats */}
      <section className="stats-grid" aria-label="Combined study statistics">
        <StatCard
          label="Total studied together"
          value={`${formatHoursDecimal(statsSummary.combinedTotalMinutes)}h`}
          subtitle={
            partnerMember
              ? `${formatMinutesHuman(statsSummary.userTotalMinutes)} you • ${formatMinutesHuman(statsSummary.partnerTotalMinutes)} ${partnerMember.displayName.split(' ')[0]}`
              : `${formatMinutesHuman(statsSummary.userTotalMinutes)} logged so far`
          }
          icon={Clock}
          tone="lavender"
        />

        <StatCard
          label="Total completed sessions"
          value={statsSummary.combinedTotalSessions}
          subtitle={`${statsSummary.todayUserSessions} completed by you today`}
          icon={CheckCircle2}
          tone="pink"
        />

        <StatCard
          label="Longest study day"
          value={
            statsSummary.longestDay.minutes > 0
              ? formatMinutesHuman(statsSummary.longestDay.minutes)
              : '—'
          }
          subtitle={
            statsSummary.longestDay.date
              ? formatMonthDay(statsSummary.longestDay.date)
              : 'No study days logged yet'
          }
          icon={Calendar}
          tone="mint"
        />

        <StatCard
          label="Shared streak"
          value={`${statsSummary.sharedStreak}d`}
          subtitle={`Daily goal: ${dailyGoalPct}% reached today`}
          icon={Flame}
          tone="amber"
        />
      </section>

      {/* Main Chart Section */}
      <section className="chart-card" style={{ marginBottom: 18 }}>
        <div className="section-heading">
          <div>
            <h2 className="section-title">
              {view === 'weekly' ? 'Weekly focus comparison' : 'Monthly focus trend (30 days)'}
            </h2>
            <p className="field-hint" style={{ marginTop: 2 }}>
              {view === 'weekly'
                ? `${formatMinutesHuman(statsSummary.weekly.totalMinutes)} combined over the last 7 days`
                : `${formatMinutesHuman(statsSummary.monthly.totalMinutes)} total • ${formatMinutesHuman(statsSummary.monthly.avgDailyMinutes)} daily average`}
            </p>
          </div>
          <span className="badge badge-lavender">
            {view === 'weekly' ? 'Bar chart' : 'Line chart'}
          </span>
        </div>

        {hasViewData ? (
          <ProgressChart
            variant={view}
            series={activeSeries}
            userName={currentMember?.displayName || 'You'}
            partnerName={partnerMember?.displayName || 'Partner'}
            hasPartner={Boolean(partnerMember)}
          />
        ) : (
          <div className="empty-state" style={{ minHeight: 280 }}>
            <span className="empty-state-icon">
              <BarChart3 size={22} />
            </span>
            <h3>No focus data for this period</h3>
            <p>
              Complete a Pomodoro focus session from the dashboard and your real progress chart will appear here.
            </p>
          </div>
        )}
      </section>

      {/* Daily Progress Breakdown */}
      <section className="analytics-grid">
        <div className="card">
          <div className="section-heading">
            <h2 className="section-title">Today&apos;s progress</h2>
            <span className="badge badge-mint">{dailyGoalPct}% of goal</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, marginBottom: 6 }}>
                <span>{currentMember?.displayName || 'You'}</span>
                <span className="mono">
                  {formatMinutesHuman(statsSummary.todayUserMinutes)} / {formatMinutesHuman(dailyGoalMinutes)}
                </span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${dailyGoalPct}%` }} />
              </div>
            </div>

            {partnerMember && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, marginBottom: 6 }}>
                  <span>{partnerMember.displayName}</span>
                  <span className="mono">
                    {formatMinutesHuman(statsSummary.todayPartnerMinutes)} / {formatMinutesHuman(dailyGoalMinutes)}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill pink"
                    style={{
                      width: `${
                        dailyGoalMinutes > 0
                          ? Math.min(100, Math.round((statsSummary.todayPartnerMinutes / dailyGoalMinutes) * 100))
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            {!hasAnyData && (
              <p className="field-hint">
                Start your first focus block to track daily goal completion together.
              </p>
            )}
          </div>
        </div>

        {/* Shared Milestones */}
        <div className="card">
          <div className="section-heading">
            <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Award size={16} color="#B8A5FF" />
              <span>Shared milestones</span>
            </h2>
            <span className="badge badge-muted">
              {milestones.filter((m) => m.unlocked).length} / {milestones.length} unlocked
            </span>
          </div>

          <div className="milestones-grid">
            {milestones.map((m) => (
              <div key={m.id} className={`milestone-card ${m.unlocked ? 'unlocked' : ''}`}>
                <div className="milestone-top">
                  <span className="milestone-title">{m.title}</span>
                  <span className={`badge ${m.unlocked ? 'badge-mint' : 'badge-muted'}`}>
                    {m.unlocked ? 'Unlocked' : `${m.progressPct}%`}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className={`progress-fill ${m.unlocked ? 'mint' : 'pink'}`}
                    style={{ width: `${m.progressPct}%` }}
                  />
                </div>
                <span className="milestone-desc">
                  {Math.min(m.currentHours, m.hours).toFixed(1)} / {m.hours} hours
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
