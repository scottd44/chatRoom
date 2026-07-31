-- Wipe old single-room messages (schema is changing to per-conversation)
truncate table messages;

-- 1. One row per pair of people who've ever chatted.
-- user_a/user_b are always stored with user_a < user_b so a pair
-- can never accidentally get two conversation rows.
create table if not exists conversations (
  id bigint generated always as identity primary key,
  user_a uuid not null references profiles(id) on delete cascade,
  user_b uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint distinct_participants check (user_a <> user_b),
  constraint ordered_participants check (user_a < user_b),
  constraint unique_pair unique (user_a, user_b)
);

alter table conversations enable row level security;

create policy "Participants can view their conversations"
  on conversations for select
  to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);

create policy "Participants can create conversations they belong to"
  on conversations for insert
  to authenticated
  with check (auth.uid() = user_a or auth.uid() = user_b);

-- 2. Messages now belong to a conversation instead of one global room.
alter table messages add column if not exists conversation_id bigint references conversations(id) on delete cascade;
alter table messages alter column conversation_id set not null;

drop policy if exists "Authenticated users can read messages" on messages;
drop policy if exists "Authenticated users can send their own messages" on messages;

create policy "Participants can read their conversation's messages"
  on messages for select
  to authenticated
  using (
    exists (
      select 1 from conversations c
      where c.id = messages.conversation_id
        and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
  );

create policy "Participants can send messages in their conversations"
  on messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from conversations c
      where c.id = messages.conversation_id
        and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
  );
