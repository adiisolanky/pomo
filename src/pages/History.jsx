import { useCallback, useEffect, useMemo, useState } from 'react';
import { History as HistoryIcon, Clock, Users, User } from 'lucide-react';
import StatCard from '../components/StatCard';
import Avatar from '../components/Avatar';
import { fetchRoomSessions } from '../supabase/db';
import { useAuth } from '../hooks/useAuth';
import { useRoom } from '../hooks/useRoom';
import {
  formatDateTime,
  formatMinutesHuman,
  formatRelativeDateHeader,
  getLocalDateKey,
  getStartOfDayMs,
  getStartOfMonthMs,
  getStartOfWeekMs,
} from '../utils/dateUtils';
import { TIMER_TYPE_META } from '../utils/timerUtils';

const FILTERS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
  { id: 'all', label: 'All time' },
];

export default function History() {
  const { user } = useAuth();
  const { roomId, currentMember, partnerMember } = useRoom();

  const [filter, setFilter] = useState('week');
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadSessions = useCallback(async () => {
    if (!roomId) return;
    setLoading(true);
    setError('');
    try {
      let startMs = null;
      if (filter === 'today') startMs = getStartOfDayMs();
      else if (filter === 'week') startMs = getStartOfWeekMs();
      else if (filter === 'month') startMs = getStartOfMonthMs();

      const rows = await fetchRoomSessions(roomId, { startMs, maxResults: 300 });
      setSessions(rows);
    } catch (err) {
      console.error('Failed to fetch study history:', err);
      setError('Could not load study history. Make sure supabase/schema.sql has been run in your project.');
    } finally {
      setLoading(false);
    }
  }, [roomId, filter]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const summary = useMemo(() => {
    let myFocusMinutes = 0;
    let partnerFocusMinutes = 0;
    let completedCount = 0;
    for (const s of sessions) {
      if (s.sessionType === 'focus' && s.status === 'completed') {
        completedCount += 1;
        if (s.userId === user?.uid) myFocusMinutes += s.duration || 0;
        else partnerFocusMinutes += s.duration || 0;
      }
    }
    return {
      myFocusMinutes,
      partnerFocusMinutes,
      combinedMinutes: myFocusMinutes + partnerFocusMinutes,
      completedCount,
    };
  }, [sessions, user?.uid]);

  const grouped = useMemo(() => {
    const groups = new Map();
    for (const s of sessions) {
      const key = s.date || getLocalDateKey(new Date(s.startedAt || Date.now()));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    }
    return Array.from(groups.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [sessions]);

  const getMemberInfo = (uid) => {
    if (uid === user?.uid) return currentMember || { displayName: 'You', avatarColor: '#B8A5FF' };
    if (partnerMember?.uid === uid) return partnerMember;
    return { displayName: 'Partner', avatarColor: '#F4B8CC' };
  };

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <div className="page-eyebrow">Session log</div>
          <h1 className="page-title">History</h1>
          <p className="page-subtitle">
            Chronological record of focus blocks and breaks across your private room.
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Filter sessions">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`segmented-btn ${filter === f.id ? 'active' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <section className="history-summary-grid" aria-label="Filtered study totals">
        <StatCard
          label="Combined focus"
          value={formatMinutesHuman(summary.combinedMinutes)}
          subtitle={`${summary.completedCount} completed focus session${summary.completedCount === 1 ? '' : 's'}`}
          icon={Users}
          tone="lavender"
        />
        <StatCard
          label={currentMember?.displayName || 'Your focus'}
          value={formatMinutesHuman(summary.myFocusMinutes)}
          subtitle="Your completed focus time"
          icon={User}
          tone="mint"
        />
        <StatCard
          label={partnerMember?.displayName || 'Partner focus'}
          value={partnerMember ? formatMinutesHuman(summary.partnerFocusMinutes) : '—'}
          subtitle={partnerMember ? "Partner's completed focus time" : 'Invite a partner to compare'}
          icon={Clock}
          tone="pink"
        />
      </section>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="card empty-state">
          <span className="spinner" />
          <p>Loading study sessions…</p>
        </div>
      ) : grouped.length === 0 ? (
        <div className="card empty-state">
          <span className="empty-state-icon">
            <HistoryIcon size={22} />
          </span>
          <h3>No sessions recorded yet</h3>
          <p>
            No completed or skipped sessions found for this timeframe. Start a timer on the dashboard to begin building your history.
          </p>
        </div>
      ) : (
        <div className="history-list">
          {grouped.map(([dateKey, items]) => (
            <section key={dateKey}>
              <h2 className="history-group-title">{formatRelativeDateHeader(dateKey)}</h2>
              <div className="history-table-wrap">
                <div className="history-row history-row-header">
                  <span>Date &amp; time</span>
                  <span>Member</span>
                  <span>Duration</span>
                  <span>Type</span>
                  <span>Status</span>
                </div>

                {items.map((session) => {
                  const member = getMemberInfo(session.userId);
                  const typeMeta = TIMER_TYPE_META[session.sessionType] || TIMER_TYPE_META.focus;
                  const typeBadge =
                    session.sessionType === 'shortBreak'
                      ? 'badge-pink'
                      : session.sessionType === 'longBreak'
                      ? 'badge-mint'
                      : 'badge-lavender';

                  return (
                    <div key={session.id} className="history-row">
                      <span className="secondary" style={{ fontSize: 13 }}>
                        {formatDateTime(session.startedAt)}
                      </span>

                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <Avatar
                          name={member.displayName}
                          photoURL={member.photoURL}
                          color={member.avatarColor}
                          size="sm"
                        />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {member.displayName}
                        </span>
                      </span>

                      <span className="mono" style={{ fontSize: 13 }}>
                        {formatMinutesHuman(session.duration)}
                      </span>

                      <span>
                        <span className={`badge ${typeBadge}`}>{typeMeta.label}</span>
                      </span>

                      <span>
                        <span
                          className={`badge ${
                            session.status === 'completed' ? 'badge-mint' : 'badge-amber'
                          }`}
                        >
                          {session.status === 'completed' ? 'Completed' : 'Skipped'}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
