# Parallel — A Shared Study Space for Two

Parallel is a private, real-time virtual study room built for two people (a couple or study partners) to stay focused together, share live presence and Pomodoro countdowns, sketch on a collaborative drawing board, and track combined academic progress.

Built to run completely within the **Supabase Free Tier** — no paid APIs, server functions, or external storage buckets required.

## Tech Stack

- **Frontend:** React 19 + Vite, JavaScript (ES6+), HTML5/CSS3
- **Routing:** React Router
- **Icons:** Lucide React
- **Charts:** Chart.js + `react-chartjs-2`
- **Backend (Supabase Free Tier):**
  - **Supabase Auth** (Email/Password signup, login, logout, password reset)
  - **PostgreSQL + Row Level Security** (profiles, private 2-person rooms, atomic room RPCs, immutable sessions, daily aggregated stats, persisted board strokes)
  - **Supabase Realtime** (one multiplexed channel per room using **Presence** for live status, **Broadcast** for zero-write drawing stroke streaming / shared timer sync / partner alerts, and **Postgres Changes** for membership updates)
- **Drawing Board:** HTML5 Canvas API with normalized `0..1` coordinates

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Create a free Supabase project & run the schema

1. Create a project at [supabase.com](https://supabase.com/).
2. Go to **SQL Editor → New Query**.
3. Paste the entire contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
   - Creates `rooms`, `profiles`, `room_members`, `sessions`, `daily_stats`, and `board_strokes` tables.
   - Enables strict **Row Level Security** so rooms are private and inaccessible to non-members.
   - Installs the auto-profile signup trigger and atomic RPCs (`create_private_room`, `join_private_room` with strict 2-member row locking, `leave_private_room`, and duplicate-protected `record_study_session`).
   - Adds `rooms` and `room_members` to the `supabase_realtime` publication.
4. *(Optional for fast local testing)* Under **Authentication → Providers → Email**, disable **Confirm email** so new accounts can sign in immediately.

### 3. Configure environment variables

Copy `.env.example` to `.env` and fill in your values from **Supabase Dashboard → Project Settings → API**:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key_here
```

### 4. Run locally

```bash
npm run dev
```

To build for production:

```bash
npm run build
npm run preview
```

## Architecture & Free-Tier Optimisations

- **Timestamp-based Timer (`src/hooks/useTimer.js`):** Countdown uses `Date.now()` rather than writing every second to the database. Independent mode persists locally in `localStorage`; Shared mode broadcasts transitions via Supabase Realtime and saves snapshots to `rooms.shared_timer` so refreshes stay in sync.
- **Duplicate Session Protection:** `record_study_session` is an atomic Postgres RPC using deterministic session IDs (`ON CONFLICT DO NOTHING`) inside the same transaction as `daily_stats` increments.
- **Ultra-light Drawing Board (`src/components/DrawingBoard.jsx`):** Live stroke points stream via Realtime **Broadcast** every 90ms (zero DB writes while dragging), and persist once to `board_strokes` when the stroke completes.
- **Presence & Disconnect Cleanup:** Uses Supabase Realtime Presence on a single `room:{roomId}` channel so statuses (`Focusing`, `Taking a break`, `Idle`, `Offline`) update automatically on disconnect.
- **Zero Mock Data:** Charts, streaks, history, and shared milestones reflect only real recorded study sessions.
