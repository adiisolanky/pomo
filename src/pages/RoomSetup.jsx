import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, KeyRound, Copy, Check, ArrowRight, LogOut } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useRoom } from '../hooks/useRoom';

export default function RoomSetup() {
  const { user, profile, logout } = useAuth();
  const { createRoom, joinRoom } = useRoom();
  const navigate = useNavigate();

  const [mode, setMode] = useState('choose'); // choose | join | created
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [createdRoom, setCreatedRoom] = useState(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async () => {
    setError('');
    setBusy(true);
    try {
      const room = await createRoom();
      setCreatedRoom(room);
      setMode('created');
    } catch (err) {
      setError(err.message || 'Could not create a study room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await joinRoom(inviteCodeInput);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Could not join that room.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!createdRoom?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(createdRoom.inviteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-card" style={{ maxWidth: 540 }}>
        <div className="auth-brand" style={{ justifyContent: 'space-between' }}>
          <span className="brand-mark">
            <span className="brand-bars" aria-hidden="true">
              <span />
              <span />
            </span>
            <span>dumbStudy</span>
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={logout}
            title="Sign out"
          >
            <LogOut size={14} />
            <span>Bahar</span>
          </button>
        </div>

        <h1 className="auth-title" style={{ marginBottom: 20 }}>
          {mode === 'created' ? 'Room ban gaya' : `Hey ${profile?.displayName || user?.email?.split('@')[0] || ''}`}
        </h1>

        {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

        {mode === 'choose' && (
          <div className="room-choice-grid">
            <button
              type="button"
              className="room-choice-card"
              onClick={handleCreate}
              disabled={busy}
            >
              <span className="stat-icon">
                <Plus size={16} />
              </span>
              <span style={{ fontSize: 15, fontWeight: 600 }}>Naya room</span>
              <span className="field-hint">Code banao aur bhejo.</span>
            </button>

            <button
              type="button"
              className="room-choice-card pink"
              onClick={() => {
                setError('');
                setMode('join');
              }}
              disabled={busy}
            >
              <span className="stat-icon pink">
                <KeyRound size={16} />
              </span>
              <span style={{ fontSize: 15, fontWeight: 600 }}>Code se jodo</span>
              <span className="field-hint">Partner ka code daalo.</span>
            </button>
          </div>
        )}

        {mode === 'join' && (
          <form onSubmit={handleJoin} className="auth-form">
            <label className="field">
              <span className="field-label">Room code</span>
              <input
                type="text"
                className="input input-code"
                placeholder="ABC123"
                maxLength={8}
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                autoFocus
                required
              />
            </label>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-lg"
                onClick={() => {
                  setError('');
                  setMode('choose');
                }}
              >
                Back
              </button>
              <button type="submit" className="btn btn-pink btn-lg" style={{ flex: 1 }} disabled={busy}>
                <span>{busy ? 'Ruko…' : 'Jodo'}</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </form>
        )}

        {mode === 'created' && createdRoom && (
          <div className="auth-form">
            <div className="invite-box" style={{ padding: '18px 20px' }}>
              <span className="invite-code-text" style={{ fontSize: 26 }}>
                {createdRoom.inviteCode}
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopy}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? 'Copy ho gaya' : 'Copy'}</span>
              </button>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg btn-full"
              onClick={() => navigate('/')}
            >
              <span>Andar chalo</span>
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
