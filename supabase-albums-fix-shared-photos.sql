-- Fixes shared-album photos not loading for recipients. The old policies
-- nested RLS three tables deep (storage.objects -> albums -> messages ->
-- conversations), and each layer re-applies its own RLS — fragile, and a
-- failure there makes createSignedUrls silently skip that photo (no visible
-- error, just a broken image). This function checks "can I view this album"
-- once, bypassing nested RLS entirely, and every policy below just calls it.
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

drop policy if exists "Conversation participants can view shared albums" on albums;
create policy "Conversation participants can view shared albums"
  on albums for select to authenticated
  using (public.can_view_album(albums.id));

drop policy if exists "Conversation participants can view photos of shared albums" on photos;
create policy "Conversation participants can view photos of shared albums"
  on photos for select to authenticated
  using (public.can_view_album(photos.album_id));

drop policy if exists "Owners and shared-conversation participants can read photos" on storage.objects;
create policy "Owners and shared-conversation participants can read photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'album-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.can_view_album(((storage.foldername(name))[2])::bigint)
    )
  );
