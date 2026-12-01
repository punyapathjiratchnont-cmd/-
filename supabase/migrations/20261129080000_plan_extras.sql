-- อัปเดตโปรเจกต์ + สุขภาพ + หมุดหมายของงาน + ความสัมพันธ์บล็อกงาน (เดิมอยู่ใน run-now.sql อย่างเดียว)
alter table public.project_updates add column if not exists health text
  constraint project_updates_health check (health in ('on_track', 'at_risk', 'off_track'));
alter table public.project_updates add column if not exists target_type text not null default 'project'
  constraint project_updates_target_type check (target_type in ('project', 'goal'));
alter table public.project_updates add column if not exists target_id uuid;
update public.project_updates set target_id = project_id where target_id is null;

grant insert (health, target_type, target_id), update (body, health), delete on public.project_updates to authenticated;
drop policy if exists project_updates_edit_own on public.project_updates;
create policy project_updates_edit_own on public.project_updates for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));
drop policy if exists project_updates_delete_own on public.project_updates;
create policy project_updates_delete_own on public.project_updates for delete to authenticated
  using (created_by = (select auth.uid()));

alter table public.project_milestones add column if not exists sort_order int not null default 0;
grant insert (sort_order), update (sort_order) on public.project_milestones to authenticated;

alter table public.team_todos add column if not exists milestone_id uuid references public.project_milestones (id) on delete set null;
create index if not exists team_todos_milestone_idx on public.team_todos (milestone_id);
grant insert (milestone_id), update (milestone_id) on public.team_todos to authenticated;

create table if not exists public.todo_dependencies (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  blocker_id uuid not null references public.team_todos (id) on delete cascade,
  blocked_id uuid not null references public.team_todos (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint todo_dependencies_no_self check (blocker_id <> blocked_id),
  constraint todo_dependencies_unique unique (blocker_id, blocked_id)
);
create index if not exists todo_dependencies_team_idx on public.todo_dependencies (team_id);

revoke all on public.todo_dependencies from anon, authenticated;
grant select, insert (id, team_id, blocker_id, blocked_id), delete on public.todo_dependencies to authenticated;
alter table public.todo_dependencies enable row level security;

drop policy if exists todo_dependencies_member on public.todo_dependencies;
create policy todo_dependencies_member on public.todo_dependencies for all to authenticated
  using (private.is_team_member(team_id))
  with check (private.is_team_member(team_id));

