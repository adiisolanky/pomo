-- ============================================================================
-- Parallel — Shared Study Space for Two (Supabase Free Tier Schema & RLS)
-- Run this entire file in: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe to re-run (idempotent).
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  invite_code text unique not null,
  created_by uuid references auth.users(id) on delete set null,
  daily_goal_minutes integer not null default 180 check (daily_goal_minutes between 15 and 960),
  focus_minutes integer not null default 50 check (focus_minutes between 1 and 180),
  short_break_minutes integer not null default 10 check (short_break_minutes between 1 and 60),
  long_break_minutes integer not null default 20 check (long_break_minutes between 1 and 90),
  shared_timer jsonb default null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student',
  email text not null default '',
  photo_url text not null default '',
  avatar_color text not null default '#B8D4EA',
  room_id uuid references public.rooms(id) on delete set null,
  daily_goal_minutes integer not null default 180 check (daily_goal_minutes between 15 and 960),
  focus_minutes integer not null default 50 check (focus_minutes between 1 and 180),
  short_break_minutes integer not null default 10 check (short_break_minutes between 1 and 60),
  long_break_minutes integer not null default 20 check (long_break_minutes between 1 and 90),
  sound_enabled boolean not null default true,
  notifications_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('host', 'partner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.sessions (
  id text primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  duration integer not null check (duration between 0 and 480),
  planned_duration integer not null check (planned_duration between 0 and 480),
  started_at bigint not null,
  completed_at bigint not null,
  date text not null,
  status text not null check (status in ('completed', 'skipped')),
  session_type text not null check (session_type in ('focus', 'shortBreak', 'longBreak')),
  mode text not null default 'independent' check (mode in ('independent', 'shared')),
  created_at timestamptz not null default now()
);

create table if not exists public.daily_stats (
  id text primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  focus_minutes integer not null default 0 check (focus_minutes >= 0),
  completed_sessions integer not null default 0 check (completed_sessions >= 0),
  updated_at bigint not null default 0
);

create table if not exists public.board_strokes (
  id text primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  uid uuid not null references auth.users(id) on delete cascade,
  tool text not null check (tool in ('pencil', 'eraser')),
  color text not null default '#B8A5FF',
  size real not null default 3,
  points jsonb not null,
  created_at bigint not null
);

-- Indexes for fast, low-cost queries
create index if not exists idx_sessions_room_started
  on public.sessions (room_id, started_at desc);

create index if not exists idx_daily_stats_room_date
  on public.daily_stats (room_id, date desc);

create index if not exists idx_board_strokes_room_created
  on public.board_strokes (room_id, created_at asc);

create index if not exists idx_room_members_user
  on public.room_members (user_id);

-- ----------------------------------------------------------------------------
-- 2. HELPER FUNCTIONS (SECURITY DEFINER to avoid RLS recursion)
-- ----------------------------------------------------------------------------

create or replace function public.is_room_member(target_room_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.room_members rm
    where rm.room_id = target_room_id
      and rm.user_id = auth.uid()
  );
$$;

create or replace function public.shares_room_with(target_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.room_members m1
    join public.room_members m2 on m1.room_id = m2.room_id
    where m1.user_id = auth.uid()
      and m2.user_id = target_user_id
  );
$$;

create or replace function public.pick_avatar_color(seed text)
returns text
language plpgsql
immutable
as $$
declare
  palette text[] := array['#B8D4EA', '#9EC3E2', '#B7DAE0', '#C5D5EA', '#D4E2EE', '#D8E8E4'];
  idx integer;
begin
  idx := (abs(hashtext(coalesce(seed, ''))) % array_length(palette, 1)) + 1;
  return palette[idx];
end;
$$;

create or replace function public.generate_invite_code(len integer default 6)
returns text
language plpgsql
volatile
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i integer;
begin
  for i in 1..len loop
    result := result || substr(alphabet, floor(random() * length(alphabet) + 1)::int, 1);
  end loop;
  return result;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. AUTO-CREATE PROFILE ON SIGNUP
-- ----------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Student'
  );

  insert into public.profiles (id, display_name, email, avatar_color)
  values (
    new.id,
    v_name,
    coalesce(new.email, ''),
    public.pick_avatar_color(new.id::text)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (Strict 2-person room privacy)
-- ----------------------------------------------------------------------------

alter table public.rooms enable row level security;
alter table public.profiles enable row level security;
alter table public.room_members enable row level security;
alter table public.sessions enable row level security;
alter table public.daily_stats enable row level security;
alter table public.board_strokes enable row level security;

-- Profiles: owner reads/edits own; room partner can read profile snapshot
drop policy if exists "profiles_select_own_or_partner" on public.profiles;
create policy "profiles_select_own_or_partner"
  on public.profiles for select
  using (id = auth.uid() or public.shares_room_with(id));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- Rooms: only members can read or update (no listing/browsing others' rooms)
drop policy if exists "rooms_select_member" on public.rooms;
create policy "rooms_select_member"
  on public.rooms for select
  using (public.is_room_member(id));

drop policy if exists "rooms_update_member" on public.rooms;
create policy "rooms_update_member"
  on public.rooms for update
  using (public.is_room_member(id))
  with check (public.is_room_member(id));

-- Room members: only members of the same room can read membership rows
drop policy if exists "room_members_select_member" on public.room_members;
create policy "room_members_select_member"
  on public.room_members for select
  using (public.is_room_member(room_id));

-- Sessions: readable by room members only; immutable writes go through RPC
drop policy if exists "sessions_select_member" on public.sessions;
create policy "sessions_select_member"
  on public.sessions for select
  using (public.is_room_member(room_id));

-- Daily stats: readable by room members only; updates go through RPC
drop policy if exists "daily_stats_select_member" on public.daily_stats;
create policy "daily_stats_select_member"
  on public.daily_stats for select
  using (public.is_room_member(room_id));

-- Board strokes: members can read, insert own strokes, and delete in their room (undo/clear)
drop policy if exists "board_strokes_select_member" on public.board_strokes;
create policy "board_strokes_select_member"
  on public.board_strokes for select
  using (public.is_room_member(room_id));

drop policy if exists "board_strokes_insert_member" on public.board_strokes;
create policy "board_strokes_insert_member"
  on public.board_strokes for insert
  with check (public.is_room_member(room_id) and uid = auth.uid());

drop policy if exists "board_strokes_update_member" on public.board_strokes;
create policy "board_strokes_update_member"
  on public.board_strokes for update
  using (public.is_room_member(room_id) and uid = auth.uid())
  with check (public.is_room_member(room_id) and uid = auth.uid());

drop policy if exists "board_strokes_delete_member" on public.board_strokes;
create policy "board_strokes_delete_member"
  on public.board_strokes for delete
  using (public.is_room_member(room_id));

-- ----------------------------------------------------------------------------
-- 5. ATOMIC RPC FUNCTIONS
-- ----------------------------------------------------------------------------

-- Create a private two-person room and assign caller as host
create or replace function public.create_private_room()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_attempt integer := 0;
  v_profile public.profiles;
  v_room public.rooms;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_profile from public.profiles where id = v_uid;

  -- Generate collision-free 6-character invite code
  loop
    v_attempt := v_attempt + 1;
    v_code := public.generate_invite_code(6);
    exit when not exists (select 1 from public.rooms where invite_code = v_code);
    if v_attempt >= 10 then
      raise exception 'Could not generate a unique invite code. Please try again.';
    end if;
  end loop;

  insert into public.rooms (
    invite_code,
    created_by,
    daily_goal_minutes,
    focus_minutes,
    short_break_minutes,
    long_break_minutes
  ) values (
    v_code,
    v_uid,
    coalesce(v_profile.daily_goal_minutes, 180),
    coalesce(v_profile.focus_minutes, 50),
    coalesce(v_profile.short_break_minutes, 10),
    coalesce(v_profile.long_break_minutes, 20)
  )
  returning * into v_room;

  insert into public.room_members (room_id, user_id, role)
  values (v_room.id, v_uid, 'host');

  update public.profiles
  set room_id = v_room.id, updated_at = now()
  where id = v_uid;

  return to_jsonb(v_room);
end;
$$;

-- Join an existing room by invite code with strict 2-member locking
create or replace function public.join_private_room(p_invite_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_invite_code, '')));
  v_room public.rooms;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if length(v_code) < 4 then
    raise exception 'Please enter a valid invitation code.';
  end if;

  select * into v_room
  from public.rooms
  where invite_code = v_code
  for update;

  if not found then
    raise exception 'No study room found with that invitation code.';
  end if;

  -- Already a member: ensure profile points to this room and return it
  if exists (
    select 1 from public.room_members
    where room_id = v_room.id and user_id = v_uid
  ) then
    update public.profiles
    set room_id = v_room.id, updated_at = now()
    where id = v_uid;
    return to_jsonb(v_room);
  end if;

  select count(*) into v_count
  from public.room_members
  where room_id = v_room.id;

  if v_count >= 2 then
    raise exception 'This study room is already full (maximum 2 members).';
  end if;

  insert into public.room_members (room_id, user_id, role)
  values (v_room.id, v_uid, 'partner');

  update public.profiles
  set room_id = v_room.id, updated_at = now()
  where id = v_uid;

  return to_jsonb(v_room);
end;
$$;

-- Leave a private room; deletes the room cleanly if no members remain
create or replace function public.leave_private_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_remaining integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  delete from public.room_members
  where room_id = p_room_id and user_id = v_uid;

  update public.profiles
  set room_id = null, updated_at = now()
  where id = v_uid and room_id = p_room_id;

  select count(*) into v_remaining
  from public.room_members
  where room_id = p_room_id;

  if v_remaining = 0 then
    delete from public.rooms where id = p_room_id;
  end if;
end;
$$;

-- Record a completed or skipped session atomically with duplicate protection
create or replace function public.record_study_session(
  p_session_id text,
  p_room_id uuid,
  p_duration integer,
  p_planned_duration integer,
  p_started_at bigint,
  p_completed_at bigint,
  p_date text,
  p_status text,
  p_session_type text,
  p_mode text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_inserted_id text;
  v_duration integer := greatest(0, least(480, coalesce(p_duration, 0)));
  v_planned integer := greatest(0, least(480, coalesce(p_planned_duration, v_duration)));
  v_is_completed_focus boolean := (p_status = 'completed' and p_session_type = 'focus' and v_duration > 0);
  v_stats_id text := p_room_id::text || '_' || v_uid::text || '_' || p_date;
  v_prev_minutes integer := 0;
  v_new_minutes integer := 0;
  v_new_sessions integer := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_room_member(p_room_id) then
    raise exception 'You are not a member of this room.';
  end if;

  if p_status not in ('completed', 'skipped') then
    raise exception 'Invalid session status.';
  end if;

  if p_session_type not in ('focus', 'shortBreak', 'longBreak') then
    raise exception 'Invalid session type.';
  end if;

  if p_mode not in ('independent', 'shared') then
    raise exception 'Invalid timer mode.';
  end if;

  insert into public.sessions (
    id, room_id, user_id, duration, planned_duration,
    started_at, completed_at, date, status, session_type, mode
  ) values (
    p_session_id, p_room_id, v_uid, v_duration, v_planned,
    p_started_at, p_completed_at, p_date, p_status, p_session_type, p_mode
  )
  on conflict (id) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is null then
    return jsonb_build_object(
      'recorded', false,
      'duplicate', true,
      'dateKey', p_date
    );
  end if;

  if v_is_completed_focus then
    select coalesce(focus_minutes, 0) into v_prev_minutes
    from public.daily_stats
    where id = v_stats_id;

    insert into public.daily_stats (
      id, room_id, user_id, date, focus_minutes, completed_sessions, updated_at
    ) values (
      v_stats_id, p_room_id, v_uid, p_date, v_duration, 1, p_completed_at
    )
    on conflict (id) do update set
      focus_minutes = public.daily_stats.focus_minutes + excluded.focus_minutes,
      completed_sessions = public.daily_stats.completed_sessions + 1,
      updated_at = excluded.updated_at
    returning focus_minutes, completed_sessions into v_new_minutes, v_new_sessions;
  end if;

  return jsonb_build_object(
    'recorded', true,
    'duplicate', false,
    'dateKey', p_date,
    'previousFocusMinutes', coalesce(v_prev_minutes, 0),
    'newFocusMinutes', coalesce(v_new_minutes, v_prev_minutes, 0),
    'newCompletedSessions', coalesce(v_new_sessions, 0)
  );
end;
$$;

-- Base table grants for signed-in users (RLS policies enforce strict 2-person room privacy)
grant usage on schema public to authenticated;
grant select, insert, update on table public.profiles to authenticated;
grant select, update on table public.rooms to authenticated;
grant select on table public.room_members to authenticated;
grant select on table public.sessions to authenticated;
grant select on table public.daily_stats to authenticated;
grant select, insert, update, delete on table public.board_strokes to authenticated;

-- Restrict RPC execution to signed-in users
grant execute on function public.is_room_member(uuid) to authenticated;
grant execute on function public.shares_room_with(uuid) to authenticated;
grant execute on function public.create_private_room() to authenticated;
grant execute on function public.join_private_room(text) to authenticated;
grant execute on function public.leave_private_room(uuid) to authenticated;
grant execute on function public.record_study_session(text, uuid, integer, integer, bigint, bigint, text, text, text, text) to authenticated;

-- Enable Postgres Changes publication for live room membership & settings updates
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_members'
  ) then
    alter publication supabase_realtime add table public.room_members;
  end if;
end $$;
