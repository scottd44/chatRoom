-- Fixes "infinite recursion detected in policy for relation messages":
-- the messages insert policy checked albums, and albums' "shared" select
-- policy checked messages right back. This function bypasses RLS on albums
-- for just this ownership check, breaking the cycle.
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
