-- ปฏิทินทีม: เป้าหมายของทีมและเช็คพอยต์ ทุกคนในทีมเพิ่ม แก้ ลบได้ (รันซ้ำได้)
create table if not exists public.team_goals (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  color text not null default 'blue' check (color in ('blue', 'green', 'orange', 'red', 'purple', 'sky')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists team_goals_team_id_idx on public.team_goals (team_id);

create table if not exists public.checkpoints (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.team_goals (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  due_date date not null,
  done_at timestamptz, -- null = ยังไม่ถึง
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists checkpoints_goal_id_idx on public.checkpoints (goal_id, due_date);

revoke all on public.team_goals, public.checkpoints from anon, authenticated;
grant select, delete, insert (team_id, name, color), update (name, color) on public.team_goals to authenticated;
grant select, delete, insert (goal_id, title, due_date), update (title, due_date, done_at) on public.checkpoints to authenticated;

alter table public.team_goals enable row level security;
alter table public.checkpoints enable row level security;

drop policy if exists team_goals_member on public.team_goals;
create policy team_goals_member on public.team_goals for all to authenticated
  using (private.is_team_member(team_id)) with check (private.is_team_member(team_id));

-- เห็นเป้าหมายได้ (ผ่าน RLS ด้านบน) = จัดการเช็คพอยต์ของเป้าหมายนั้นได้
drop policy if exists checkpoints_member on public.checkpoints;
create policy checkpoints_member on public.checkpoints for all to authenticated
  using (exists (select 1 from public.team_goals g where g.id = goal_id))
  with check (exists (select 1 from public.team_goals g where g.id = goal_id));
