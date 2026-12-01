-- รวมระบบงาน: หน้า To-do ใช้ตาราง tasks (สถานะ รับงาน ตรวจงาน งานร่วม กองกลาง ตามสเปค) (รันซ้ำได้)
-- งาน To-do เดิมถูกคัดลอกมาเป็นงานโดยใช้ id เดิม ตาราง team_todos เก็บไว้เป็นสำรอง ไม่ถูกลบ

-- ---------------------------------------------------------------------------
-- "งานโดดๆ" = งานในโปรเจกต์ซ่อนของทีม (inbox) ไม่แสดงเป็นโปรเจกต์ในหน้าจอ
-- ---------------------------------------------------------------------------
alter table public.projects add column if not exists is_inbox boolean not null default false;
create unique index if not exists projects_one_inbox on public.projects (team_id) where is_inbox;

create or replace function private.team_inbox(p_team_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select id into v_id from public.projects where team_id = p_team_id and is_inbox;
  if v_id is null then
    insert into public.projects (team_id, name, is_inbox) values (p_team_id, 'ไม่มีโปรเจกต์', true)
    on conflict do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.projects where team_id = p_team_id and is_inbox;
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function private.team_inbox_on_create() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.team_inbox(new.id);
  return null;
end;
$$;
drop trigger if exists teams_create_inbox on public.teams;
create trigger teams_create_inbox after insert on public.teams
  for each row execute function private.team_inbox_on_create();

select private.team_inbox(id) from public.teams;

-- โปรเจกต์ inbox: ห้ามเก็บถาวร ห้ามเปลี่ยนเป็นโปรเจกต์ปกติ
create or replace function private.guard_inbox() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.is_inbox and (new.archived or not new.is_inbox) then
    raise exception 'แก้โปรเจกต์นี้ไม่ได้' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists projects_guard_inbox on public.projects;
create trigger projects_guard_inbox before update on public.projects
  for each row execute function private.guard_inbox();

-- เก็บถาวรโปรเจกต์ = งานข้างในไม่หาย กลายเป็นงานโดดๆ
create or replace function private.release_archived_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.archived and not old.archived then
    update public.tasks set project_id = private.team_inbox(new.team_id), milestone_id = null
    where project_id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists projects_release_tasks on public.projects;
create trigger projects_release_tasks after update of archived on public.projects
  for each row execute function private.release_archived_project();

-- ---------------------------------------------------------------------------
-- งาน: หมุดหมาย + ย้ายโปรเจกต์ได้ (ในทีมเดียวกันเท่านั้น)
-- ---------------------------------------------------------------------------
alter table public.tasks add column if not exists milestone_id uuid references public.project_milestones (id) on delete set null;
create index if not exists tasks_milestone_idx on public.tasks (milestone_id);
grant update (project_id, milestone_id) on public.tasks to authenticated;

create or replace function private.check_task_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.project_id is distinct from old.project_id then
    if (select team_id from public.projects where id = new.project_id)
       is distinct from (select team_id from public.projects where id = old.project_id) then
      raise exception 'ย้ายงานข้ามทีมไม่ได้' using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.projects where id = new.project_id and archived) then
      raise exception 'โปรเจกต์นี้เก็บถาวรแล้ว' using errcode = 'check_violation';
    end if;
    -- หมุดหมายของโปรเจกต์เดิมไม่ตามมา
    if new.milestone_id is not distinct from old.milestone_id then
      new.milestone_id := null;
    end if;
  end if;
  if new.milestone_id is not null
     and not exists (select 1 from public.project_milestones m where m.id = new.milestone_id and m.project_id = new.project_id) then
    raise exception 'หมุดหมายต้องอยู่ในโปรเจกต์เดียวกับงาน' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_check_project on public.tasks;
create trigger tasks_check_project before insert or update of project_id, milestone_id on public.tasks
  for each row execute function private.check_task_project();

-- ประวัติของโปรเจกต์ (หน้าโปรเจกต์) เห็นการสร้าง/แก้งานด้วย
drop trigger if exists tasks_history on public.tasks;
create trigger tasks_history after insert or update or delete on public.tasks
  for each row execute function private.log_plan_change();

-- ประวัติงาน: ย้ายโปรเจกต์ลงประวัติด้วย
create or replace function private.log_task_move() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.task_events (task_id, actor_id, type, from_value, to_value)
  values (new.id, auth.uid(), 'project', old.project_id::text, new.project_id::text);
  return null;
end;
$$;
drop trigger if exists tasks_log_move on public.tasks;
create trigger tasks_log_move after update of project_id on public.tasks
  for each row when (old.project_id is distinct from new.project_id)
  execute function private.log_task_move();

-- ---------------------------------------------------------------------------
-- ความสัมพันธ์บล็อกงาน และไฟล์แนบ ชี้ไปที่ tasks (id เดิม)
-- ---------------------------------------------------------------------------
create or replace function private.can_access_todo_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1 from public.tasks t join public.projects p on p.id = t.project_id
    where t.id = split_part(p_name, '/', 1)::uuid and private.is_team_member(p.team_id)
  ) or exists (
    select 1 from public.team_todos t
    where t.id = split_part(p_name, '/', 1)::uuid and private.is_team_member(t.team_id)
  );
exception when invalid_text_representation then
  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- คัดลอกงาน To-do เดิมมาเป็นงาน (ปิด trigger แจ้งเตือนระหว่างคัดลอก จะได้ไม่มีแจ้งเตือนย้อนหลังรัว)
-- ---------------------------------------------------------------------------
alter table public.comments disable trigger comments_notify;
alter table public.checklist_items disable trigger checklist_log_change;
alter table public.task_events disable trigger task_events_notify;
alter table public.tasks disable trigger tasks_history;

insert into public.tasks (
  id, project_id, milestone_id, title, description, status, owner_id, assigned_by, accepted_at,
  due_date, deadline, priority, labels, is_blocked, completed_at, created_by, created_at
)
select
  t.id,
  coalesce(
    (select p.id from public.projects p where p.id = t.project_id and not p.archived),
    (select p.id from public.projects p
     where p.team_id = t.team_id and not p.archived and not p.is_inbox
       and lower(btrim(p.name)) = lower(btrim(t.tag)) order by p.created_at limit 1),
    private.team_inbox(t.team_id)
  ),
  (select m.id from public.project_milestones m where m.id = t.milestone_id and m.project_id = t.project_id),
  left(btrim(t.title), 200),
  left(t.details, 5000),
  case when t.done_at is not null then 'done' when o.user_id is null then 'pool' else 'todo' end,
  case when t.done_at is null or o.user_id is not null then o.user_id end,
  case when o.added_by is distinct from o.user_id then o.added_by end,
  case when o.user_id is not null then coalesce(o.created_at, t.created_at) end,
  t.due_date,
  t.deadline,
  case when t.priority < 4 then 1 else 4 end,
  (select coalesce(array_agg(l), '{}') from (
     select l from unnest(t.labels) l
     union
     -- แท็กที่ไม่ตรงกับโปรเจกต์ไหน เก็บเป็นป้าย
     select t.tag where t.tag is not null and btrim(t.tag) <> '' and not exists (
       select 1 from public.projects p where p.team_id = t.team_id and lower(btrim(p.name)) = lower(btrim(t.tag)))
     limit 10) x),
  coalesce(t.is_blocked, false),
  t.done_at,
  t.created_by,
  t.created_at
from public.team_todos t
left join lateral (
  select a.user_id, a.added_by, a.created_at from public.todo_assignees a
  where a.todo_id = t.id order by a.created_at, a.user_id limit 1
) o on true
where btrim(t.title) <> ''
on conflict (id) do nothing;

-- คนทำคนอื่นๆ = ผู้ช่วย
insert into public.task_participants (task_id, user_id, role)
select a.todo_id, a.user_id, 'helper'
from public.todo_assignees a
join public.tasks k on k.id = a.todo_id
where a.user_id is distinct from k.owner_id
on conflict (task_id, user_id) do nothing;

insert into public.checklist_items (id, task_id, title, done, created_at)
select i.id, i.todo_id, left(btrim(i.title), 200), i.done_at is not null, i.created_at
from public.todo_items i join public.tasks k on k.id = i.todo_id
where btrim(i.title) <> ''
on conflict (id) do nothing;

insert into public.comments (id, task_id, author_id, body, created_at)
select c.id, c.todo_id, c.created_by, left(c.body, 2000), c.created_at
from public.todo_comments c join public.tasks k on k.id = c.todo_id
on conflict (id) do nothing;

alter table public.comments enable trigger comments_notify;
alter table public.checklist_items enable trigger checklist_log_change;
alter table public.task_events enable trigger task_events_notify;
alter table public.tasks enable trigger tasks_history;

-- ความสัมพันธ์บล็อกงานชี้ไปที่ tasks แทน
alter table public.todo_dependencies drop constraint if exists todo_dependencies_blocker_id_fkey;
alter table public.todo_dependencies drop constraint if exists todo_dependencies_blocked_id_fkey;
delete from public.todo_dependencies d
where not exists (select 1 from public.tasks where id = d.blocker_id)
   or not exists (select 1 from public.tasks where id = d.blocked_id);
alter table public.todo_dependencies add constraint todo_dependencies_blocker_id_fkey
  foreign key (blocker_id) references public.tasks (id) on delete cascade;
alter table public.todo_dependencies add constraint todo_dependencies_blocked_id_fkey
  foreign key (blocked_id) references public.tasks (id) on delete cascade;

-- ---------------------------------------------------------------------------
-- ออกจากทีม: งานถูกคืนกองกลางโดย release_tasks แล้ว แจ้งเพื่อนในทีมสั้นๆ
-- ---------------------------------------------------------------------------
create or replace function private.member_left_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_member uuid;
begin
  if not exists (select 1 from public.teams where id = old.team_id) then return null; end if;
  select display_name into v_name from public.profiles where id = old.user_id;
  for v_member in select user_id from public.team_members where team_id = old.team_id loop
    insert into public.notifications (user_id, type, actor_id, body, url)
    values (v_member, 'member_left', null,
            coalesce(v_name, 'สมาชิก') || ' ออกจากทีมแล้ว งานที่ค้างกลับไปกองกลาง', '/todo');
  end loop;
  return null;
end;
$$;

revoke execute on function private.team_inbox(uuid), private.team_inbox_on_create(), private.guard_inbox(),
  private.release_archived_project(), private.check_task_project(), private.log_task_move()
from public;
