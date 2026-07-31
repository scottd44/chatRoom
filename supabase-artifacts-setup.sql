-- Allow messages to optionally carry a shared AI Studio artifact
alter table messages add column if not exists message_type text not null default 'text';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'messages_message_type_check'
  ) then
    alter table messages
      add constraint messages_message_type_check
      check (message_type in ('text', 'artifact'));
  end if;
end $$;

alter table messages add column if not exists artifact_title text;
alter table messages add column if not exists artifact_html text;
