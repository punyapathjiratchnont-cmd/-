-- เป้าหมาย (ซ้อนได้ 4 ชั้น) → โปรเจกต์ (มีหลักไมล์ + อัปเดต) → งาน (team_todos) → งานย่อย (รันซ้ำได้)

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  parent_id uuid references public.goals (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  owner_id uuid references public.profiles (id) on delete set null,
  target_date date,
  status text not null default 'planning' check (status in ('planning', 'doing', 'done', 'cancelled')),
  health_override text check (health_override in ('normal', 'risk', 'late')), -- null = คำนวณเอง
  archived boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists goals_team_id_idx on public.goals (team_id);
create index if not exists goals_parent_id_idx on public.goals (parent_id);

alter table public.projects add column if not exists goal_id uuid references public.goals (id) on delete set null;
alter table public.projects add column if not exists description text not null default ''
  constraint projects_description check (char_length(description) <= 2000);
alter table public.projects add column if not exists owner_id uuid references public.profiles (id) on delete set null;
alter table public.projects add column if not exists target_date date;
alter table public.projects add column if not exists status text not null default 'planning'
  constraint projects_status check (status in ('planning', 'doing', 'done', 'cancelled'));
alter table public.projects add column if not exists health_override text
  constraint projects_health check (health_override in ('normal', 'risk', 'late'));
alter table public.projects add column if not exists update_every_days smallint not null default 7
  constraint projects_update_every check (update_every_days between 1 and 90);

alter table public.team_todos add column if not exists project_id uuid references public.projects (id) on delete set null;
alter table public.team_todos add column if not exists is_blocked boolean not null default false;
create index if not exists team_todos_project_id_idx on public.team_todos (project_id);

create table if not exists public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  due_date date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists project_milestones_project_idx on public.project_milestones (project_id);

create table if not exists public.project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists project_updates_project_idx on public.project_updates (project_id, created_at);

create table if not exists public.project_update_comments (
  id uuid primary key default gen_random_uuid(),
  update_id uuid not null references public.project_updates (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists project_update_comments_idx on public.project_update_comments (update_id, created_at);

-- ประวัติ: ใคร ทำอะไร เมื่อไร (เขียนได้จาก trigger เท่านั้น)
create table if not exists public.plan_events (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  entity text not null,
  entity_id uuid not null,
  project_id uuid,
  action text not null check (action in ('created', 'updated', 'deleted')),
  changes jsonb not null default '{}',
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists plan_events_project_idx on public.plan_events (project_id, created_at);
create index if not exists plan_events_entity_idx on public.plan_events (entity_id, created_at);

-- ---------------------------------------------------------------------------
-- กันวนลูป จำกัด 4 ชั้น และห้ามโยงข้ามทีม
-- ---------------------------------------------------------------------------
create or replace function private.check_goal_parent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_cursor uuid := new.parent_id;
  v_team uuid;
  v_above int := 0;
  v_height int;
begin
  if new.parent_id is null then return new; end if;
  -- กันสองคนย้ายสวนกันพร้อมกันจนเกิดวงวน
  perform pg_advisory_xact_lock(hashtext(new.team_id::text));
  select team_id into v_team from public.goals where id = new.parent_id;
  if v_team is distinct from new.team_id then
    raise exception 'เป้าหมายแม่ต้องอยู่ทีมเดียวกัน' using errcode = 'check_violation';
  end if;
  while v_cursor is not null loop
    if v_cursor = new.id then
      raise exception 'ย้ายไม่ได้ จะทำให้เป้าหมายวนลูป' using errcode = 'check_violation';
    end if;
    v_above := v_above + 1;
    exit when v_above > 4;
    select parent_id into v_cursor from public.goals where id = v_cursor;
  end loop;
  with recursive below (id, level) as (
    select new.id, 1
    union all
    select g.id, b.level + 1 from public.goals g join below b on g.parent_id = b.id where b.level < 5
  )
  select max(level) into v_height from below;
  if v_above + v_height > 4 then
    raise exception 'ซ้อนเป้าหมายได้ไม่เกิน 4 ชั้น' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists goals_check_parent on public.goals;
create trigger goals_check_parent before insert or update of parent_id on public.goals
  for each row execute function private.check_goal_parent();

create or replace function private.check_project_goal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.goal_id is not null and not exists (select 1 from public.goals g where g.id = new.goal_id and g.team_id = new.team_id) then
    raise exception 'เป้าหมายต้องอยู่ทีมเดียวกับโปรเจกต์' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists projects_check_goal on public.projects;
create trigger projects_check_goal before insert or update of goal_id on public.projects
  for each row execute function private.check_project_goal();

create or replace function private.check_todo_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.project_id is not null and not exists (select 1 from public.projects p where p.id = new.project_id and p.team_id = new.team_id) then
    raise exception 'โปรเจกต์ต้องอยู่ทีมเดียวกับงาน' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists team_todos_check_project on public.team_todos;
create trigger team_todos_check_project before insert or update of project_id on public.team_todos
  for each row execute function private.check_todo_project();

-- ---------------------------------------------------------------------------
-- บันทึกประวัติ
-- ---------------------------------------------------------------------------
create or replace function private.log_plan_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_changes jsonb := '{}';
  v_team uuid;
  v_project uuid;
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(n.key, n.value), '{}') into v_changes
    from jsonb_each(to_jsonb(new)) n
    where to_jsonb(old) -> n.key is distinct from n.value;
    if v_changes = '{}' then return null; end if;
  else
    v_changes := jsonb_build_object('name', coalesce(v_row ->> 'name', v_row ->> 'title', v_row ->> 'body'));
  end if;

  if tg_table_name = 'projects' then
    v_project := (v_row ->> 'id')::uuid;
  else
    v_project := (v_row ->> 'project_id')::uuid;
  end if;
  v_team := (v_row ->> 'team_id')::uuid;
  if v_team is null then
    select team_id into v_team from public.projects where id = v_project;
  end if;
  -- ทีมกำลังถูกลบ: ไม่ต้องบันทึก
  if v_team is null or not exists (select 1 from public.teams where id = v_team) then return null; end if;

  insert into public.plan_events (team_id, entity, entity_id, project_id, action, changes, actor_id)
  values (v_team, tg_table_name, (v_row ->> 'id')::uuid, v_project,
          case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end,
          v_changes, auth.uid());
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['goals', 'projects', 'team_todos', 'project_milestones', 'project_updates'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_history', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.log_plan_change()', t || '_history', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- สิทธิ์: ทีมแบนราบ สมาชิกทุกคนสร้างและแก้ได้ (เป้าหมาย/โปรเจกต์ไม่มีสิทธิ์ลบ ใช้เก็บถาวร)
-- ---------------------------------------------------------------------------
revoke all on public.goals, public.project_milestones, public.project_updates, public.project_update_comments, public.plan_events
  from anon, authenticated;
grant select,
  insert (id, team_id, parent_id, name, description, owner_id, target_date, status, health_override),
  update (parent_id, name, description, owner_id, target_date, status, health_override, archived)
  on public.goals to authenticated;
grant insert (id, goal_id, description, owner_id, target_date, status, health_override, update_every_days),
  update (goal_id, description, owner_id, target_date, status, health_override, update_every_days)
  on public.projects to authenticated;
grant insert (project_id, is_blocked), update (project_id, is_blocked) on public.team_todos to authenticated;
grant select, delete, insert (id, project_id, name, due_date), update (name, due_date, done_at) on public.project_milestones to authenticated;
grant select, insert (id, project_id, body) on public.project_updates to authenticated;
grant select, insert (id, update_id, body) on public.project_update_comments to authenticated;
grant select on public.plan_events to authenticated;

alter table public.goals enable row level security;
alter table public.project_milestones enable row level security;
alter table public.project_updates enable row level security;
alter table public.project_update_comments enable row level security;
alter table public.plan_events enable row level security;

drop policy if exists goals_member on public.goals;
create policy goals_member on public.goals for all to authenticated
  using (private.is_team_member(team_id)) with check (private.is_team_member(team_id));

drop policy if exists project_milestones_member on public.project_milestones;
create policy project_milestones_member on public.project_milestones for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id))
  with check (exists (select 1 from public.projects p where p.id = project_id));

drop policy if exists project_updates_member on public.project_updates;
create policy project_updates_member on public.project_updates for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id))
  with check (exists (select 1 from public.projects p where p.id = project_id));

drop policy if exists project_update_comments_member on public.project_update_comments;
create policy project_update_comments_member on public.project_update_comments for all to authenticated
  using (exists (select 1 from public.project_updates u where u.id = update_id))
  with check (exists (select 1 from public.project_updates u where u.id = update_id));

drop policy if exists plan_events_member on public.plan_events;
create policy plan_events_member on public.plan_events for select to authenticated
  using (private.is_team_member(team_id));
