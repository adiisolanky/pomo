import { useEffect, useState } from 'react';
import { Copy, Check, UserPlus } from 'lucide-react';
import Avatar from './Avatar';
import { TIMER_TYPE_META, computeRemainingMs, formatCountdown } from '../utils/timerUtils';

const STATUS_META = {
  focusing: { label: 'Focusing', badge: 'badge-lavender', dot: 'focusing' },
  break: { label: 'Taking a break', badge: 'badge-pink', dot: 'break' },
  idle: { label: 'Idle', badge: 'badge-mint', dot: 'idle' },
  offline: { label: 'Offline', badge: 'badge-muted', dot: 'offline' },
};

function resolvePresenceStatus(entry) {
  if (!entry) return 'offline';
  if (entry.status === 'offline') return 'offline';
  // Consider stale entries offline after 3 hours if disconnected abnormally
  if (typeof entry.lastSeen === 'number' && Date.now() - entry.lastSeen > 3 * 60 * 60 * 1000) {
    return 'offline';
  }
  if (entry.status === 'focusing' && typeof entry.endsAt === 'number' && entry.endsAt <= Date.now()) {
    return 'idle';
  }
  if (entry.status === 'break' && typeof entry.endsAt === 'number' && entry.endsAt <= Date.now()) {
    return 'idle';
  }
  return entry.status || 'idle';
}

function MemberStatusRow({ member, entry, isYou, serverTimeOffset }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const statusKey = resolvePresenceStatus(entry);
  const meta = STATUS_META[statusKey] || STATUS_META.offline;
  const sessionMeta = TIMER_TYPE_META[entry?.sessionType] || TIMER_TYPE_META.focus;

  const isRunning =
    (statusKey === 'focusing' || statusKey === 'break') && typeof entry?.endsAt === 'number';

  useEffect(() => {
    if (!isRunning) return () => {};
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isRunning, entry?.endsAt]);

  const remainingMs = isRunning
    ? computeRemainingMs({ status: 'running', endsAt: entry.endsAt }, nowMs + serverTimeOffset)
    : null;

  let detailText = 'Not connected right now';
  if (statusKey === 'focusing' || statusKey === 'break') {
    detailText = `${sessionMeta.label} • ${entry?.mode === 'shared' ? 'Shared' : 'Independent'} mode`;
  } else if (statusKey === 'idle') {
    detailText = entry?.completedCount
      ? `${entry.completedCount} session${entry.completedCount === 1 ? '' : 's'} completed`
      : 'Ready to begin';
  }

  return (
    <div className="presence-card">
      <div className="presence-avatar-wrap">
        <Avatar
          name={member?.displayName}
          photoURL={member?.photoURL}
          color={member?.avatarColor || (isYou ? '#B8A5FF' : '#F4B8CC')}
          size="md"
        />
        <span className={`presence-dot ${meta.dot}`} aria-hidden="true" />
      </div>

      <div className="presence-info">
        <div className="presence-name-row">
          <span className="presence-name">
            {member?.displayName || 'Study Partner'}
            {isYou && <span className="muted" style={{ fontWeight: 400 }}> (you)</span>}
          </span>
          <span className={`badge ${meta.badge}`}>{meta.label}</span>
        </div>
        <div className="presence-detail">{detailText}</div>
      </div>

      {isRunning && remainingMs !== null && (
        <div className="presence-countdown" aria-label="Remaining time">
          {formatCountdown(remainingMs)}
        </div>
      )}
    </div>
  );
}

export default function UserStatus({
  currentMember,
  partnerMember,
  presence = {},
  inviteCode,
  serverTimeOffset = 0,
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!inviteCode) return;
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="card">
      <div className="section-heading">
        <h3 className="section-title">Study room status</h3>
        <span className="badge badge-muted">
          {partnerMember ? '2 / 2 members' : '1 / 2 members'}
        </span>
      </div>

      <div className="presence-list">
        <MemberStatusRow
          member={currentMember}
          entry={currentMember?.uid ? presence[currentMember.uid] : null}
          isYou
          serverTimeOffset={serverTimeOffset}
        />

        {partnerMember ? (
          <MemberStatusRow
            member={partnerMember}
            entry={partnerMember?.uid ? presence[partnerMember.uid] : null}
            isYou={false}
            serverTimeOffset={serverTimeOffset}
          />
        ) : (
          <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 500 }}>
              <UserPlus size={15} color="#F4B8CC" />
              <span>Waiting for your study partner</span>
            </div>
            <p className="field-hint">
              Share this private invitation code so they can join your room. Only two people can ever join.
            </p>
            {inviteCode && (
              <div className="invite-box">
                <span className="invite-code-text">{inviteCode}</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopy}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
