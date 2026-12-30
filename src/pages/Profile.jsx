import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Check, LogOut, DoorOpen, Bell, Volume2, Upload } from 'lucide-react';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';
import { useAuth } from '../hooks/useAuth';
import { useRoom } from '../hooks/useRoom';
import { useNotification } from '../context/NotificationContext';
import { AVATAR_PALETTE } from '../supabase/db';
import { requestBrowserNotificationPermission, playChime } from '../utils/soundUtils';
import { DEFAULT_TIMER_SETTINGS } from '../utils/timerUtils';

function compressImageToDataUrl(file, maxSize = 160) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ratio = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/webp', 0.78));
      };
      img.onerror = () => reject(new Error('Could not read image file.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Could not load file.'));
    reader.readAsDataURL(file);
  });
}

export default function Profile() {
  const { user, profile, saveProfileUpdates, logout } = useAuth();
  const { room, partnerMember, dailyGoalMinutes, saveRoomSettings, leaveRoom } = useRoom();
  const { notify } = useNotification();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || '');
  const [avatarColor, setAvatarColor] = useState(profile?.avatarColor || AVATAR_PALETTE[0]);
  const [goalMinutes, setGoalMinutes] = useState(dailyGoalMinutes || 180);
  const [focusMinutes, setFocusMinutes] = useState(
    profile?.preferences?.focusMinutes ?? DEFAULT_TIMER_SETTINGS.focusMinutes
  );
  const [shortBreakMinutes, setShortBreakMinutes] = useState(
    profile?.preferences?.shortBreakMinutes ?? DEFAULT_TIMER_SETTINGS.shortBreakMinutes
  );
  const [longBreakMinutes, setLongBreakMinutes] = useState(
    profile?.preferences?.longBreakMinutes ?? DEFAULT_TIMER_SETTINGS.longBreakMinutes
  );
  const [soundEnabled, setSoundEnabled] = useState(profile?.preferences?.soundEnabled ?? true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    profile?.preferences?.notificationsEnabled ?? false
  );

  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setPhotoURL(profile.photoURL || '');
    setAvatarColor(profile.avatarColor || AVATAR_PALETTE[0]);
    setGoalMinutes(dailyGoalMinutes || profile.dailyGoalMinutes || 180);
    setFocusMinutes(profile.preferences?.focusMinutes ?? DEFAULT_TIMER_SETTINGS.focusMinutes);
    setShortBreakMinutes(
      profile.preferences?.shortBreakMinutes ?? DEFAULT_TIMER_SETTINGS.shortBreakMinutes
    );
    setLongBreakMinutes(
      profile.preferences?.longBreakMinutes ?? DEFAULT_TIMER_SETTINGS.longBreakMinutes
    );
    setSoundEnabled(profile.preferences?.soundEnabled ?? true);
    setNotificationsEnabled(profile.preferences?.notificationsEnabled ?? false);
  }, [profile, dailyGoalMinutes]);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 160);
      setPhotoURL(dataUrl);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleNotifications = async () => {
    if (!notificationsEnabled) {
      const perm = await requestBrowserNotificationPermission();
      if (perm === 'granted') {
        setNotificationsEnabled(true);
        notify({ title: 'Browser notifications enabled', tone: 'mint' });
      } else if (perm === 'unsupported') {
        notify({
          title: 'Notifications not supported',
          description: 'Your browser does not support desktop notifications.',
          tone: 'amber',
        });
      } else {
        notify({
          title: 'Permission denied',
          description: 'Enable notifications in your browser site settings.',
          tone: 'amber',
        });
      }
    } else {
      setNotificationsEnabled(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    if (displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }

    const f = Math.max(1, Math.min(180, Math.round(Number(focusMinutes) || 50)));
    const s = Math.max(1, Math.min(60, Math.round(Number(shortBreakMinutes) || 10)));
    const l = Math.max(1, Math.min(90, Math.round(Number(longBreakMinutes) || 20)));
    const g = Math.max(15, Math.min(960, Math.round(Number(goalMinutes) || 180)));

    setSaving(true);
    try {
      await saveProfileUpdates({
        displayName: displayName.trim(),
        photoURL: photoURL.trim(),
        avatarColor,
        dailyGoalMinutes: g,
        preferences: {
          focusMinutes: f,
          shortBreakMinutes: s,
          longBreakMinutes: l,
          soundEnabled,
          notificationsEnabled,
        },
      });
      if (room?.id) {
        await saveRoomSettings({ dailyGoalMinutes: g });
      }
      notify({ title: 'Profile updated', tone: 'mint' });
    } catch (err) {
      setError(err.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCode = async () => {
    if (!room?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(room.inviteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleLeaveRoom = async () => {
    setLeaving(true);
    try {
      await leaveRoom();
      setLeaveModalOpen(false);
      navigate('/room-setup');
    } catch (err) {
      notify({ title: 'Could not leave room', description: err.message, tone: 'pink' });
    } finally {
      setLeaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <main className="page-container">
      <div className="page-header">
        <div>
          <div className="page-eyebrow">Account & Preferences</div>
          <h1 className="page-title">Profile</h1>
          <p className="page-subtitle">
            Manage your appearance, Pomodoro defaults, notifications, and private room.
          </p>
        </div>

        <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
          <LogOut size={15} />
          <span>Sign out</span>
        </button>
      </div>

      <div className="profile-grid">
        <form className="card" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {error && <div className="alert alert-error">{error}</div>}

          <div className="avatar-picker-row">
            <Avatar name={displayName || user?.email} photoURL={photoURL} color={avatarColor} size="xl" />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handleImageUpload}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  <span>Upload photo</span>
                </button>
                {photoURL && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPhotoURL('')}
                  >
                    Remove photo
                  </button>
                )}
              </div>

              <div className="color-swatches" role="group" aria-label="Avatar background color">
                {AVATAR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`color-swatch ${avatarColor === hex ? 'active' : ''}`}
                    style={{ backgroundColor: hex }}
                    onClick={() => setAvatarColor(hex)}
                    aria-label={`Select avatar color ${hex}`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="profile-two-col">
            <label className="field">
              <span className="field-label">Display name</span>
              <input
                type="text"
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={40}
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Email</span>
              <input type="email" className="input" value={user?.email || ''} disabled />
            </label>
          </div>

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 18 }}>
            <h2 className="section-title" style={{ marginBottom: 14 }}>Timer defaults &amp; goal</h2>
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

            <label className="field" style={{ marginTop: 14 }}>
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
                Common goals: 120m (2h), 180m (3h), 240m (4h). Updates room goal for both partners.
              </span>
            </label>
          </div>

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}>
            <h2 className="section-title" style={{ marginBottom: 6 }}>Notifications</h2>

            <div className="toggle-row">
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Volume2 size={15} color="#B8A5FF" />
                  <span>Notification sounds</span>
                </div>
                <div className="field-hint">Play a soft chime when sessions finish or your partner joins.</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={soundEnabled}
                className={`switch ${soundEnabled ? 'on' : ''}`}
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) playChime('partner');
                }}
              >
                <span className="switch-thumb" />
              </button>
            </div>

            <div className="toggle-row">
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Bell size={15} color="#F4B8CC" />
                  <span>Browser notifications</span>
                </div>
                <div className="field-hint">Show desktop alerts only after granting browser permission.</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationsEnabled}
                className={`switch ${notificationsEnabled ? 'on' : ''}`}
                onClick={handleToggleNotifications}
              >
                <span className="switch-thumb" />
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>

        <div className="dashboard-side">
          <div className="card">
            <h2 className="section-title" style={{ marginBottom: 12 }}>Private study room</h2>
            {room ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <div className="field-label" style={{ marginBottom: 6 }}>Invitation code</div>
                  <div className="invite-box">
                    <span className="invite-code-text">{room.inviteCode}</span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyCode}>
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <div className="card-subtle">
                  <div className="field-label" style={{ marginBottom: 6 }}>Members ({partnerMember ? '2 / 2' : '1 / 2'})</div>
                  <div style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>
                    {displayName || 'You'}
                  </div>
                  <div style={{ fontSize: 13.5, color: partnerMember ? 'var(--text-primary)' : 'var(--text-muted)', marginTop: 4 }}>
                    {partnerMember ? partnerMember.displayName : 'Waiting for partner to join'}
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-danger btn-full"
                  onClick={() => setLeaveModalOpen(true)}
                >
                  <DoorOpen size={15} />
                  <span>Leave study room</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={() => navigate('/room-setup')}
              >
                Create or join a room
              </button>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={leaveModalOpen}
        onClose={() => setLeaveModalOpen(false)}
        title="Leave this study room?"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setLeaveModalOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={handleLeaveRoom} disabled={leaving}>
              {leaving ? 'Leaving…' : 'Leave room'}
            </button>
          </>
        }
      >
        <p className="secondary" style={{ fontSize: 14, lineHeight: 1.55 }}>
          You&apos;ll be disconnected from this room&apos;s live timer, status updates, and shared drawing board.
          If you are the last member, the room will be removed.
        </p>
      </Modal>
    </main>
  );
}
