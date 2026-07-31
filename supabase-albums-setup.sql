-- 1. Albums: single-owner, theme + layout are Gemini's structured-output result
create table if not exists albums (
  id bigint generated always as identity primary key,
  owner_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  theme jsonb not null default '{}'::jsonb,
  layout jsonb not null default '[]'::jsonb,
  layout_version int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table albums enable row level security;

create policy "Owners can view their own albums"
  on albums for select to authenticated
  using (auth.uid() = owner_id);

create policy "Owners can create albums"
  on albums for insert to authenticated
  with check (auth.uid() = owner_id);

create policy "Owners can update their own albums"
  on albums for update to authenticated
  using (auth.uid() = owner_id);

-- 2. Photos: belong to one album, owner-managed
create table if not exists photos (
  id bigint generated always as identity primary key,
  album_id bigint not null references albums(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  storage_path text not null,
  caption text,
  taken_at timestamptz,
  latitude double precision,
  longitude double precision,
  width int,
  height int,
  created_at timestamptz not null default now()
);

alter table photos enable row level security;

create policy "Owners can manage their own photos"
  on photos for all to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- 3. Messages: let an album be shared the same way artifacts are.
-- Must happen before the policies in steps 4-5 below, since those reference
-- messages.album_id.
alter table messages add column if not exists album_id bigint references albums(id) on delete set null;
alter table messages add column if not exists album_title text;

do $$
begin
  alter table messages drop constraint if exists messages_message_type_check;
  alter table messages
    add constraint messages_message_type_check
    check (message_type in ('text', 'artifact', 'album'));
end $$;

-- 4. Helper functions. Both are SECURITY DEFINER so they bypass RLS on the
-- tables they query internally — needed because these tables' policies
-- reference each other (messages -> albums -> messages), and a direct
-- subquery instead of a bypassing function causes Postgres to report
-- "infinite recursion detected in policy for relation X". They also avoid
-- stacking nested RLS three tables deep, which was silently breaking
-- createSignedUrls for shared photos (denied rows just came back with no
-- signed URL and no visible error, rather than an outright failure).

-- Owner-only — used to gate sharing/inserting so a recipient can't re-share
-- an album they don't own.
create or replace function public.owns_album(target_album_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from albums a where a.id = target_album_id and a.owner_id = auth.uid()
  );
$$;

-- Owner OR a participant of a conversation the album was shared into —
-- used to gate read access.
create or replace function public.can_view_album(target_album_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from albums a
    where a.id = target_album_id
      and (
        a.owner_id = auth.uid()
        or exists (
          select 1 from messages m
          join conversations c on c.id = m.conversation_id
          where m.album_id = a.id
            and m.message_type = 'album'
            and (c.user_a = auth.uid() or c.user_b = auth.uid())
        )
      )
  );
$$;

drop policy if exists "Participants can send messages in their conversations" on messages;

create policy "Participants can send messages in their conversations"
  on messages for insert to authenticated
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from conversations c
      where c.id = messages.conversation_id
        and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
    and (
      message_type <> 'album'
      or public.owns_album(messages.album_id)
    )
  );

-- 5. "Shared with me" read policies, using can_view_album from step 4.
create policy "Conversation participants can view shared albums"
  on albums for select to authenticated
  using (public.can_view_album(albums.id));

create policy "Conversation participants can view photos of shared albums"
  on photos for select to authenticated
  using (public.can_view_album(photos.album_id));

-- 6. Storage bucket for photo files (private — access goes through signed URLs)
insert into storage.buckets (id, name, public)
values ('album-photos', 'album-photos', false)
on conflict (id) do nothing;

create policy "Album owners can upload their own photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'album-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Album owners can update their own photos"
  on storage.objects for update to authenticated
  using (bucket_id = 'album-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Album owners can delete their own photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'album-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Owners and shared-conversation participants can read photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'album-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.can_view_album(((storage.foldername(name))[2])::bigint)
    )
  );
