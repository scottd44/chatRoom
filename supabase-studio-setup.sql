-- AI Studio: persist generation history, and support live multiplayer game sessions.

-- One row per generation turn (prompt + resulting artifact), so a user's Studio
-- transcript survives tab switches / reloads.
create table if not exists studio_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null,
  title text not null,
  html text not null,
  type text not null,
  synthesized_text text not null,
  created_at timestamptz not null default now()
);

create index if not exists studio_generations_user_id_created_at_idx
  on studio_generations (user_id, created_at);

alter table studio_generations enable row level security;

drop policy if exists "studio_generations_select_own" on studio_generations;
create policy "studio_generations_select_own"
  on studio_generations for select
  using (auth.uid() = user_id);

drop policy if exists "studio_generations_insert_own" on studio_generations;
create policy "studio_generations_insert_own"
  on studio_generations for insert
  with check (auth.uid() = user_id);

drop policy if exists "studio_generations_delete_own" on studio_generations;
create policy "studio_generations_delete_own"
  on studio_generations for delete
  using (auth.uid() = user_id);

-- A live, two-player game session for a shared artifact. State itself is relayed
-- peer-to-peer over a Supabase Realtime broadcast channel keyed by this row's id
-- (see src/lib/gameSession.js) — this table just records who's invited.
create table if not exists game_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  html text not null,
  created_at timestamptz not null default now()
);

alter table game_sessions enable row level security;

drop policy if exists "game_sessions_select_participant" on game_sessions;
create policy "game_sessions_select_participant"
  on game_sessions for select
  using (auth.uid() = host_id or auth.uid() = guest_id);

drop policy if exists "game_sessions_insert_host" on game_sessions;
create policy "game_sessions_insert_host"
  on game_sessions for insert
  with check (auth.uid() = host_id);

-- Let a shared artifact message also point at a live game session.
alter table messages add column if not exists game_session_id uuid references game_sessions(id) on delete set null;

do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'messages_message_type_check'
  ) then
    alter table messages drop constraint messages_message_type_check;
  end if;

  alter table messages
    add constraint messages_message_type_check
    check (message_type in ('text', 'artifact', 'album', 'game'));
end $$;
