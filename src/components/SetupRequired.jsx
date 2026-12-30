import { AlertTriangle, KeyRound } from 'lucide-react';
import { missingSupabaseKeys } from '../supabase/config';

export default function SetupRequired() {
  return (
    <div className="auth-page">
      <div className="setup-card">
        <div className="brand-mark" style={{ marginBottom: 20 }}>
          <span className="brand-bars" aria-hidden="true">
            <span />
            <span />
          </span>
          <span>Parallel</span>
        </div>

        <div className="alert alert-info" style={{ marginBottom: 18 }}>
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Supabase configuration required</strong>
            <div style={{ marginTop: 3 }}>
              Parallel is a real-time multi-user app backed by Supabase Auth, PostgreSQL (with Row
              Level Security), and Supabase Realtime. Add your free-tier project credentials to
              enable sign-in, private rooms, synced timers, and the shared drawing board.
            </div>
          </div>
        </div>

        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
          <KeyRound size={16} color="#B8A5FF" />
          Missing environment variables
        </h2>
        <p className="field-hint" style={{ marginBottom: 12 }}>
          Copy <code>.env.example</code> to <code>.env</code> in the project root, fill in these keys
          from <strong>Supabase Dashboard → Project Settings → API</strong>, then restart the dev server:
        </p>

        <pre className="code-block">
          {missingSupabaseKeys.map((k) => `${k}=...`).join('\n')}
        </pre>

        <div style={{ marginTop: 18, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <strong>Checklist in Supabase Dashboard (Free tier):</strong>
          <ul style={{ margin: '8px 0 0 18px', padding: 0 }}>
            <li>Open <strong>SQL Editor → New Query</strong> and run the entire contents of <code>supabase/schema.sql</code>.</li>
            <li>Copy your <strong>Project URL</strong> and <strong>anon public key</strong> into <code>.env</code>.</li>
            <li>Optional for quick local testing: disable &ldquo;Confirm email&rdquo; under <strong>Authentication → Providers → Email</strong>.</li>
            <li>Run <code>npm run dev</code> after saving <code>.env</code>.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
