-- To-do list ของทีม: หัวข้องาน + งานย่อย + ผู้รับกี่คนก็ได้ + แท็กโปรเจกต์ (รันซ้ำได้)
-- งานที่ยังไม่มีผู้รับ = งานเปิดรับ ใครในทีมกดรับได้
create table if not exists public.team_todos (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  tag text check (char_length(btrim(tag)) between 1 and 40), -- ชื่อโปรเจกต์
  done_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists team_todos_team_id_idx on public.team_todos (team_id, created_at);

create table if not exists public.todo_items (
  id uuid primary key default gen_random_uuid(),
  todo_id uuid not null references public.team_todos (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  done_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists todo_items_todo_id_idx on public.todo_items (todo_id, created_at);

create table if not exists public.todo_assignees (
  todo_id uuid not null references public.team_todos (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (todo_id, user_id)
);

revoke all on public.team_todos, public.todo_items, public.todo_assignees from anon, authenticated;
grant select, delete, insert (team_id, title, tag), update (title, tag, done_at) on public.team_todos to authenticated;
grant select, delete, insert (todo_id, title), update (title, done_at) on public.todo_items to authenticated;
grant select, delete, insert (todo_id, user_id) on public.todo_assignees to authenticated;

alter table public.team_todos enable row level security;
alter table public.todo_items enable row level security;
alter table public.todo_assignees enable row level security;

drop policy if exists team_todos_member on public.team_todos;
create policy team_todos_member on public.team_todos for all to authenticated
  using (private.is_team_member(team_id)) with check (private.is_team_member(team_id));

drop policy if exists todo_items_member on public.todo_items;
create policy todo_items_member on public.todo_items for all to authenticated
  using (exists (select 1 from public.team_todos t where t.id = todo_id))
  with check (exists (select 1 from public.team_todos t where t.id = todo_id));

-- เห็นงานได้ = จัดการผู้รับได้ แต่ผู้รับต้องอยู่ในทีมของงานนั้น
drop policy if exists todo_assignees_member on public.todo_assignees;
create policy todo_assignees_member on public.todo_assignees for all to authenticated
  using (exists (select 1 from public.team_todos t where t.id = todo_id))
  with check (exists (
    select 1 from public.team_todos t
    join public.team_members m on m.team_id = t.team_id
    where t.id = todo_assignees.todo_id and m.user_id = todo_assignees.user_id
  ));

-- ออกจากทีมแล้วหลุดจากงานของทีมนั้น งานที่ไม่เหลือใครจะกลับเป็นงานเปิดรับ
create or replace function private.drop_todo_assignments() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.todo_assignees a using public.team_todos t
  where t.id = a.todo_id and t.team_id = old.team_id and a.user_id = old.user_id;
  return null;
end;
$$;
drop trigger if exists team_members_drop_todos on public.team_members;
create trigger team_members_drop_todos after delete on public.team_members
  for each row execute function private.drop_todo_assignments();
