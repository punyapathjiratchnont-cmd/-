-- ขั้นที่ 2–3: งาน การมอบหมาย/ตอบรับ กองกลาง คอมเมนต์ และประวัติ
-- เนื้อหางานสมาชิกแก้ตรง ๆ ได้ ส่วน "สถานะ" และ "เจ้าของ" เปลี่ยนได้ผ่านฟังก์ชันเท่านั้น
-- เพื่อบังคับกติกาตอบรับที่ฐานข้อมูล ไม่ใช่แค่หน้าจอ

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  parent_id uuid references public.tasks (id) on delete cascade, -- งานย่อย (ขั้นที่ 4)
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  status text not null check (status in ('pool', 'pending', 'todo', 'doing', 'review', 'done')),
  owner_id uuid references public.profiles (id) on delete set null,
  reviewer_id uuid references public.profiles (id) on delete set null, -- เวอร์ชัน 2
  coordinator_id uuid references public.profiles (id) on delete set null, -- ขั้นที่ 4
  task_type text not null default 'single' check (task_type in ('single', 'split', 'together', 'checklist')),
  due_date date,
  due_time time,
  deadline date,
  priority smallint not null default 4 check (priority between 1 and 4),
  labels text[] not null default '{}' check (cardinality(labels) <= 10),
  repeat text check (repeat in ('daily', 'weekdays', 'weekly', 'monthly', 'yearly')),
  is_blocked boolean not null default false,
  assigned_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  proposed_due_date date, -- ผู้รับขอเลื่อน รอผู้มอบตอบ
  completed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- งานมีเจ้าของ 1 คนเสมอ ถ้าไม่มีต้องอยู่กองกลาง (งานที่เสร็จแล้วยกเว้น เผื่อเจ้าของลบบัญชี)
  constraint tasks_owner_matches_status check (
    status = 'done' or (status = 'pool') = (owner_id is null)
  )
);
create index tasks_project_id_idx on public.tasks (project_id);
create index tasks_owner_id_idx on public.tasks (owner_id);

create table public.task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  type text not null,
  from_value text,
  to_value text,
  note text,
  created_at timestamptz not null default clock_timestamp()
);
create index task_events_task_id_idx on public.task_events (task_id, created_at);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index comments_task_id_idx on public.comments (task_id, created_at);

-- ---------------------------------------------------------------------------
-- ฟังก์ชันตรวจสิทธิ์
-- ---------------------------------------------------------------------------
create function private.can_access_project(p_project_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
    where p.id = p_project_id and private.is_team_member(p.team_id)
  );
$$;

create function private.can_access_task(p_task_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tasks t
    where t.id = p_task_id and private.can_access_project(t.project_id)
  );
$$;

create function private.is_project_member(p_project_id uuid, p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
    join public.team_members m on m.team_id = p.team_id
    where p.id = p_project_id and m.user_id = p_user_id
  );
$$;

-- ล็อกแถวงานที่ผู้เรียกมีสิทธิ์เห็น
create function private.lock_task(p_task_id uuid) returns public.tasks
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks;
begin
  select * into v_task from public.tasks
  where id = p_task_id and private.can_access_project(project_id)
  for update;
  if not found then
    raise exception 'ไม่พบงาน' using errcode = 'insufficient_privilege';
  end if;
  return v_task;
end;
$$;

-- ---------------------------------------------------------------------------
-- ประวัติ: บันทึกอัตโนมัติเมื่อสถานะ เจ้าของ หรือวันครบกำหนดเปลี่ยน
-- ---------------------------------------------------------------------------
create function private.log_task_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.task_events (task_id, actor_id, type, to_value)
    values (new.id, auth.uid(), 'created', new.status);
    return null;
  end if;
  if old.status is distinct from new.status then
    insert into public.task_events (task_id, actor_id, type, from_value, to_value)
    values (new.id, auth.uid(), 'status', old.status, new.status);
  end if;
  if old.owner_id is distinct from new.owner_id then
    insert into public.task_events (task_id, actor_id, type, from_value, to_value)
    values (new.id, auth.uid(), 'owner', old.owner_id::text, new.owner_id::text);
  end if;
  if old.due_date is distinct from new.due_date then
    insert into public.task_events (task_id, actor_id, type, from_value, to_value)
    values (new.id, auth.uid(), 'due_date', old.due_date::text, new.due_date::text);
  end if;
  return null;
end;
$$;

create trigger tasks_log_change
  after insert or update on public.tasks
  for each row execute function private.log_task_change();

-- ---------------------------------------------------------------------------
-- คนออกจากทีมหรือลบบัญชี → งานที่ยังไม่เสร็จกลับกองกลาง
-- ---------------------------------------------------------------------------
create function private.release_tasks(p_user_id uuid, p_team_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.tasks t
  set status = 'pool', owner_id = null, assigned_by = null, accepted_at = null, proposed_due_date = null
  from public.projects p
  where p.id = t.project_id and t.owner_id = p_user_id and t.status <> 'done'
    and (p_team_id is null or p.team_id = p_team_id);
$$;

create function private.release_tasks_of_removed_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.teams where id = old.team_id) then
    perform private.release_tasks(old.user_id, old.team_id);
  end if;
  return null;
end;
$$;

create trigger team_members_release_tasks
  after delete on public.team_members
  for each row execute function private.release_tasks_of_removed_member();

create function private.release_tasks_of_deleted_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.release_tasks(old.id, null);
  return old;
end;
$$;

create trigger profiles_release_tasks
  before delete on public.profiles
  for each row execute function private.release_tasks_of_deleted_profile();

-- ---------------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------------
create function public.create_task(
  p_project_id uuid,
  p_title text,
  p_owner_id uuid default null,
  p_due_date date default null,
  p_due_time time default null,
  p_priority smallint default 4,
  p_repeat text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_me uuid := auth.uid();
begin
  if not private.can_access_project(p_project_id)
     or exists (select 1 from public.projects where id = p_project_id and archived) then
    raise exception 'ไม่มีสิทธิ์สร้างงานในโปรเจกต์นี้' using errcode = 'insufficient_privilege';
  end if;
  if p_owner_id is not null and not private.is_project_member(p_project_id, p_owner_id) then
    raise exception 'ผู้รับงานไม่ได้อยู่ในทีม' using errcode = 'check_violation';
  end if;

  insert into public.tasks (
    project_id, title, owner_id, status, due_date, due_time, priority, repeat,
    assigned_by, accepted_at, created_by
  ) values (
    p_project_id, btrim(p_title), p_owner_id,
    case when p_owner_id is null then 'pool' when p_owner_id = v_me then 'todo' else 'pending' end,
    p_due_date, p_due_time, coalesce(p_priority, 4), p_repeat,
    case when p_owner_id <> v_me then v_me end,
    case when p_owner_id = v_me then now() end,
    v_me
  ) returning id into v_id;
  return v_id;
end;
$$;

-- ใครก็มอบงานให้ใครก็ได้ (null = ส่งกลับกองกลาง) มอบให้ตัวเองข้ามขั้นตอบรับ
create function public.assign_task(p_task_id uuid, p_owner_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
  v_me uuid := auth.uid();
begin
  if v_task.status = 'done' then
    raise exception 'งานเสร็จแล้ว เปิดงานใหม่ก่อนจึงมอบได้' using errcode = 'check_violation';
  end if;
  if p_owner_id is not distinct from v_task.owner_id then
    return;
  end if;
  if p_owner_id is not null and not private.is_project_member(v_task.project_id, p_owner_id) then
    raise exception 'ผู้รับงานไม่ได้อยู่ในทีม' using errcode = 'check_violation';
  end if;
  update public.tasks set
    owner_id = p_owner_id,
    status = case when p_owner_id is null then 'pool' when p_owner_id = v_me then 'todo' else 'pending' end,
    assigned_by = case when p_owner_id <> v_me then v_me end,
    accepted_at = case when p_owner_id = v_me then now() end,
    proposed_due_date = null
  where id = p_task_id;
end;
$$;

-- หยิบงานจากกองกลาง
create function public.claim_task(p_task_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if v_task.status <> 'pool' then
    raise exception 'มีคนหยิบงานนี้ไปแล้ว' using errcode = 'check_violation';
  end if;
  update public.tasks
  set owner_id = auth.uid(), status = 'todo', assigned_by = null, accepted_at = now()
  where id = p_task_id;
end;
$$;

-- ผู้รับเท่านั้น: accept / reject (ต้องมีเหตุผล) / postpone (ต้องเสนอวันใหม่)
create function public.respond_task(
  p_task_id uuid, p_action text, p_reason text default null, p_date date default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
  v_back uuid;
begin
  if v_task.status <> 'pending' or v_task.owner_id is distinct from auth.uid() then
    raise exception 'เฉพาะผู้รับงานที่รอตอบรับเท่านั้น' using errcode = 'insufficient_privilege';
  end if;

  if p_action = 'accept' then
    update public.tasks set status = 'todo', accepted_at = now(), proposed_due_date = null
    where id = p_task_id;

  elsif p_action = 'reject' then
    if coalesce(btrim(p_reason), '') = '' then
      raise exception 'ใส่เหตุผลที่ปฏิเสธก่อน' using errcode = 'check_violation';
    end if;
    -- กลับหาผู้มอบ ถ้าผู้มอบไม่อยู่ในทีมแล้วให้เข้ากองกลาง
    if private.is_project_member(v_task.project_id, v_task.assigned_by) then
      v_back := v_task.assigned_by;
    end if;
    insert into public.task_events (task_id, actor_id, type, note)
    values (p_task_id, auth.uid(), 'rejected', left(btrim(p_reason), 500));
    update public.tasks set
      owner_id = v_back,
      status = case when v_back is null then 'pool' else 'todo' end,
      assigned_by = null,
      accepted_at = null,
      proposed_due_date = null
    where id = p_task_id;

  elsif p_action = 'postpone' then
    if p_date is null then
      raise exception 'เลือกวันใหม่ที่เสนอก่อน' using errcode = 'check_violation';
    end if;
    insert into public.task_events (task_id, actor_id, type, from_value, to_value, note)
    values (p_task_id, auth.uid(), 'postpone_requested', v_task.due_date::text, p_date::text,
            nullif(left(btrim(coalesce(p_reason, '')), 500), ''));
    update public.tasks set proposed_due_date = p_date where id = p_task_id;

  else
    raise exception 'คำสั่งไม่ถูกต้อง' using errcode = 'check_violation';
  end if;
end;
$$;

-- ผู้มอบตอบคำขอเลื่อน: ยอมรับ = ใช้วันใหม่และถือว่าผู้รับรับงานแล้ว (เป็นวันที่ผู้รับเสนอเอง)
create function public.answer_postpone(p_task_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if v_task.status <> 'pending' or v_task.proposed_due_date is null
     or v_task.assigned_by is distinct from auth.uid() then
    raise exception 'เฉพาะผู้มอบงานเท่านั้น' using errcode = 'insufficient_privilege';
  end if;
  insert into public.task_events (task_id, actor_id, type, to_value)
  values (p_task_id, auth.uid(), case when p_accept then 'postpone_accepted' else 'postpone_declined' end,
          v_task.proposed_due_date::text);
  if p_accept then
    update public.tasks
    set due_date = proposed_due_date, proposed_due_date = null, status = 'todo', accepted_at = now()
    where id = p_task_id;
  else
    update public.tasks set proposed_due_date = null where id = p_task_id;
  end if;
end;
$$;

-- สมาชิกทุกคนเปลี่ยนสถานะงานที่รับแล้วได้ (บันทึกในประวัติ) รอตรวจเปิดในเวอร์ชัน 2
create function public.set_task_status(p_task_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_next date;
begin
  if p_status is null or p_status not in ('todo', 'doing', 'done') then
    raise exception 'สถานะไม่ถูกต้อง' using errcode = 'check_violation';
  end if;
  if v_task.status in ('pool', 'pending') then
    raise exception 'งานนี้ต้องมีคนรับก่อน' using errcode = 'check_violation';
  end if;
  if v_task.status = p_status then
    return;
  end if;
  if v_task.owner_id is null then
    raise exception 'งานนี้ไม่มีเจ้าของแล้ว สร้างงานใหม่แทน' using errcode = 'check_violation';
  end if;

  -- งานทำซ้ำ: ติ๊กเสร็จแล้วเลื่อนไปรอบถัดไปแทน (เหมือน to-do เดิม)
  if p_status = 'done' and v_task.repeat is not null and v_task.due_date is not null then
    v_next := v_task.due_date;
    loop
      v_next := case v_task.repeat
        when 'daily' then v_next + 1
        when 'weekdays' then v_next + case extract(isodow from v_next) when 5 then 3 when 6 then 2 else 1 end
        when 'weekly' then v_next + 7
        when 'monthly' then (v_next + interval '1 month')::date
        else (v_next + interval '1 year')::date
      end;
      exit when v_next > v_today;
    end loop;
    insert into public.task_events (task_id, actor_id, type, from_value, to_value)
    values (p_task_id, auth.uid(), 'repeated', v_task.due_date::text, v_next::text);
    update public.tasks set status = 'todo', due_date = v_next, is_blocked = false where id = p_task_id;
    return;
  end if;

  update public.tasks set
    status = p_status,
    completed_at = case when p_status = 'done' then now() end,
    is_blocked = case when p_status = 'done' then false else is_blocked end
  where id = p_task_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- สิทธิ์และ RLS
-- ---------------------------------------------------------------------------
revoke all on public.tasks, public.task_events, public.comments from anon, authenticated;

grant select, delete,
  update (title, description, due_date, due_time, deadline, priority, labels, repeat, is_blocked)
  on public.tasks to authenticated;
grant select on public.task_events to authenticated; -- เพิ่มได้ผ่าน trigger/ฟังก์ชันเท่านั้น
grant select, insert (task_id, author_id, body) on public.comments to authenticated;

revoke execute on all functions in schema private from public;
grant execute on function private.can_access_project(uuid), private.can_access_task(uuid) to authenticated;

revoke execute on function
  public.create_task(uuid, text, uuid, date, time, smallint, text),
  public.assign_task(uuid, uuid),
  public.claim_task(uuid),
  public.respond_task(uuid, text, text, date),
  public.answer_postpone(uuid, boolean),
  public.set_task_status(uuid, text)
from public, anon;
grant execute on function
  public.create_task(uuid, text, uuid, date, time, smallint, text),
  public.assign_task(uuid, uuid),
  public.claim_task(uuid),
  public.respond_task(uuid, text, text, date),
  public.answer_postpone(uuid, boolean),
  public.set_task_status(uuid, text)
to authenticated;

alter table public.tasks enable row level security;
alter table public.task_events enable row level security;
alter table public.comments enable row level security;

create policy tasks_select on public.tasks for select to authenticated
  using (private.can_access_project(project_id));
create policy tasks_update on public.tasks for update to authenticated
  using (private.can_access_project(project_id)) with check (private.can_access_project(project_id));
-- ลบได้เฉพาะคนสร้าง ตอนที่งานยังไม่ไปถึงมือคนอื่น
create policy tasks_delete on public.tasks for delete to authenticated
  using (
    private.can_access_project(project_id)
    and created_by = (select auth.uid())
    and (owner_id is null or owner_id = (select auth.uid()))
  );

create policy task_events_select on public.task_events for select to authenticated
  using (private.can_access_task(task_id));

create policy comments_select on public.comments for select to authenticated
  using (private.can_access_task(task_id));
create policy comments_insert on public.comments for insert to authenticated
  with check (private.can_access_task(task_id) and author_id = (select auth.uid()));
