-- 1. Profiles table (one row per signed-up account)
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

alter table profiles enable row level security;

create policy "Profiles are viewable by authenticated users"
  on profiles for select
  to authenticated
  using (true);

create policy "Users can insert their own profile"
  on profiles for insert
  to authenticated
  with check (auth.uid() = id);

-- 2. Auto-create a profile row whenever someone signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 3. Wipe old test messages (they used fake "User A"/"User B" senders with no real account)
truncate table messages;

-- 4. Point messages at real accounts instead of free-text sender names
alter table messages drop column if exists sender;
alter table messages add column if not exists sender_id uuid references public.profiles(id);
alter table messages alter column sender_id set not null;

-- 5. Lock messages down to logged-in users only
drop policy if exists "Allow public read" on messages;
drop policy if exists "Allow public insert" on messages;

create policy "Authenticated users can read messages"
  on messages for select
  to authenticated
  using (true);

create policy "Authenticated users can send their own messages"
  on messages for insert
  to authenticated
  with check (auth.uid() = sender_id);
