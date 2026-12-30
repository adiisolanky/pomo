import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, Mail } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { getAuthErrorMessage } from '../supabase/auth';
import Modal from '../components/Modal';

export default function Login() {
  const { login, sendResetEmail } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStatus, setResetStatus] = useState({ type: '', message: '' });
  const [resetBusy, setResetBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ email, password });
      navigate('/');
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setResetStatus({ type: '', message: '' });
    if (!resetEmail.trim()) {
      setResetStatus({ type: 'error', message: 'Please enter your account email.' });
      return;
    }
    setResetBusy(true);
    try {
      await sendResetEmail(resetEmail);
      setResetStatus({
        type: 'success',
        message: 'Password reset link sent. Check your inbox.',
      });
    } catch (err) {
      setResetStatus({ type: 'error', message: getAuthErrorMessage(err) });
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark">
            <span className="brand-bars" aria-hidden="true">
              <span />
              <span />
            </span>
            <span>Parallel</span>
          </span>
        </div>

        <h1 className="auth-title">Welcome back</h1>
        <p className="auth-subtitle">Sign in to rejoin your private study space.</p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {error && <div className="alert alert-error">{error}</div>}

          <label className="field">
            <span className="field-label">Email</span>
            <input
              type="email"
              className="input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </label>

          <label className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="field-label">Password</span>
              <button
                type="button"
                className="auth-link"
                style={{ fontSize: 12 }}
                onClick={() => {
                  setResetEmail(email);
                  setResetStatus({ type: '', message: '' });
                  setForgotOpen(true);
                }}
              >
                Forgot password?
              </button>
            </div>
            <input
              type="password"
              className="input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          <button type="submit" className="btn btn-primary btn-lg btn-full" disabled={submitting}>
            {submitting ? (
              <span className="spinner spinner-sm" style={{ borderTopColor: '#17171f' }} />
            ) : (
              <LogIn size={16} />
            )}
            <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
          </button>
        </form>

        <div className="auth-footer">
          New to Parallel?{' '}
          <Link to="/signup" className="auth-link">
            Create an account
          </Link>
        </div>
      </div>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset password"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setForgotOpen(false)}>
              Close
            </button>
            <button type="submit" form="forgot-form" className="btn btn-primary" disabled={resetBusy}>
              <Mail size={15} />
              <span>{resetBusy ? 'Sending…' : 'Send reset link'}</span>
            </button>
          </>
        }
      >
        <form id="forgot-form" onSubmit={handleForgotSubmit} className="auth-form">
          <p className="field-hint">
            Enter the email linked to your Parallel account and we&apos;ll send a reset link.
          </p>
          {resetStatus.message && (
            <div className={`alert ${resetStatus.type === 'success' ? 'alert-success' : 'alert-error'}`}>
              {resetStatus.message}
            </div>
          )}
          <label className="field">
            <span className="field-label">Email address</span>
            <input
              type="email"
              className="input"
              placeholder="you@example.com"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              required
            />
          </label>
        </form>
      </Modal>
    </main>
  );
}
