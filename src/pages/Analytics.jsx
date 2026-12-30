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
          <h1 className="page-title">Stats</h1>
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
          label="Saath mein"
          value={`${formatHoursDecimal(statsSummary.combinedTotalMinutes)}h`}
          subtitle={
            partnerMember
              ? `${formatMinutesHuman(statsSummary.userTotalMinutes)} tum • ${formatMinutesHuman(statsSummary.partnerTotalMinutes)} ${partnerMember.displayName.split(' ')[0]}`
              : `${formatMinutesHuman(statsSummary.userTotalMinutes)} ab tak`
          }
          icon={Clock}
          tone="lavender"
        />

        <StatCard
          label="Sessions"
          value={statsSummary.combinedTotalSessions}
          subtitle={`Aaj ${statsSummary.todayUserSessions}`}
          icon={CheckCircle2}
          tone="pink"
        />

        <StatCard
          label="Best day"
          value={
            statsSummary.longestDay.minutes > 0
              ? formatMinutesHuman(statsSummary.longestDay.minutes)
              : '—'
          }
          subtitle={
            statsSummary.longestDay.date
              ? formatMonthDay(statsSummary.longestDay.date)
              : 'Abhi koi nahi'
          }
          icon={Calendar}
          tone="mint"
        />

        <StatCard
          label="Streak"
          value={`${statsSummary.sharedStreak}d`}
          subtitle={`Aaj ${dailyGoalPct}%`}
          icon={Flame}
          tone="amber"
        />
      </section>

      {/* Main Chart Section */}
      <section className="chart-card" style={{ marginBottom: 18 }}>
        <div className="section-heading">
          <div>
            <h2 className="section-title">
              {view === 'weekly' ? 'Is hafte' : '30 din'}
            </h2>
            <p className="field-hint" style={{ marginTop: 2 }}>
              {view === 'weekly'
                ? `${formatMinutesHuman(statsSummary.weekly.totalMinutes)} total`
                : `${formatMinutesHuman(statsSummary.monthly.totalMinutes)} total • ${formatMinutesHuman(statsSummary.monthly.avgDailyMinutes)} / day`}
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
            <h3>Abhi kuch nahi hai</h3>
            <p>
              Ek session khatam karo, yahan aa jayega.
            </p>
          </div>
        )}
      </section>

      {/* Daily Progress Breakdown */}
      <section className="analytics-grid">
        <div className="card">
          <div className="section-heading">
            <h2 className="section-title">Aaj ka</h2>
            <span className="badge badge-mint">{dailyGoalPct}%</span>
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
                Pehla session shuru karo.
              </p>
            )}
          </div>
        </div>

        {/* Shared Milestones */}
        <div className="card">
          <div className="section-heading">
            <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Award size={16} color="#5D92C1" />
              <span>Milestones</span>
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
