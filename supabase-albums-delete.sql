-- Lets an owner delete their own albums.
--
-- supabase-albums-setup.sql created SELECT/INSERT/UPDATE policies on `albums`
-- but no DELETE policy, so with RLS on, a delete silently affected 0 rows.
-- `photos` already has a FOR ALL policy and the storage bucket already has a
-- delete policy, so this is the only missing piece — photo rows cascade via
-- `photos.album_id references albums(id) on delete cascade`, and the storage
-- objects are removed client-side by deleteAlbum() in src/lib/albums.js.
--
-- Messages that shared the album keep their row (messages.album_id is
-- ON DELETE SET NULL) and render as "no longer available".

create policy "Owners can delete their own albums"
  on albums for delete to authenticated
  using (auth.uid() = owner_id);
