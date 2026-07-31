-- Live game state needs to be durable, not just relayed peer-to-peer over a
-- broadcast channel: broadcast-only sync means a player who has the artifact
-- modal closed (or opens it after the other player already made moves) never
-- catches up — they only see updates made *after* they happen to have the
-- modal open at the same moment as their opponent. Persisting the latest
-- state on game_sessions and syncing it via postgres_changes fixes both:
-- reopening the modal always loads the current board, and it keeps updating
-- live while open without needing to leave and come back.

alter table game_sessions add column if not exists state jsonb;

drop policy if exists "game_sessions_update_participant" on game_sessions;
create policy "game_sessions_update_participant"
  on game_sessions for update
  using (auth.uid() = host_id or auth.uid() = guest_id)
  with check (auth.uid() = host_id or auth.uid() = guest_id);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_sessions'
  ) then
    alter publication supabase_realtime add table game_sessions;
  end if;
end $$;
