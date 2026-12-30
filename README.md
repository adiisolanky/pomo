# dumbStudy
 real-time virtual study room built for two people  to stay focused together, share live presence and Pomodoro countdowns, sketch on a collaborative drawing board, and track combined academic progress.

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


