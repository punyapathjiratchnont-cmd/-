-- งานร่วม 3 แบบ, ผู้ช่วย, ติดตาม, สะกิด, ขอความช่วยเหลือ, @พูดถึง, อัปเดตประจำวัน,
-- การแจ้งเตือน (กระดิ่ง = แหล่งข้อมูลจริง, Push/อีเมลส่งตามหลัง) และงานตามเวลา

-- ---------------------------------------------------------------------------
-- ตาราง
-- ---------------------------------------------------------------------------
alter table public.teams add column daily_time time not null default '09:00';
grant update (daily_time) on public.teams to authenticated;

alter table public.profiles
  add column quiet_start time,
  add column quiet_end time;
grant update (quiet_start, quiet_end) on public.profiles to authenticated;

alter table public.tasks add column pending_reminded_at timestamptz;

create table public.task_participants (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('member', 'helper')),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  unique (task_id, user_id)
);
create index task_participants_user_idx on public.task_participants (user_id);

create table public.watchers (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

create table public.nudges (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 200),
  day date not null default (now() at time zone 'Asia/Bangkok')::date,
  created_at timestamptz not null default now(),
  unique (task_id, from_user, to_user, day)
);

create table public.daily_updates (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  date date not null,
  yesterday text not null default '' check (char_length(yesterday) <= 2000),
  today text not null default '' check (char_length(today) <= 2000),
  blockers text not null default '' check (char_length(blockers) <= 1000),
  away boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, user_id, date)
);

create table public.help_requests (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete cascade,
  daily_update_id uuid unique references public.daily_updates (id) on delete cascade,
  requested_by uuid references public.profiles (id) on delete set null,
  target_user uuid references public.profiles (id) on delete set null, -- null = ทั้งทีม
  note text not null check (char_length(btrim(note)) between 1 and 1000),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index help_requests_team_idx on public.help_requests (team_id) where not resolved;

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  starts_at timestamptz not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (task_id, starts_at)
);
create table public.poll_votes (
  option_id uuid not null references public.poll_options (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (option_id, user_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  task_id uuid references public.tasks (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  body text not null,
  url text not null,
  count int not null default 1,
  read_at timestamptz,
  pushed_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unpushed_idx on public.notifications (created_at) where pushed_at is null;

create table public.notification_prefs (
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  enabled boolean not null,
  primary key (user_id, type)
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- ตัวช่วย
-- ---------------------------------------------------------------------------
create function private.bkk_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Bangkok')::date $$;

create function private.task_team(p_task_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.team_id from public.tasks t join public.projects p on p.id = t.project_id where t.id = p_task_id;
$$;

create function private.person(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select display_name from public.profiles where id = p_user), 'ระบบ');
$$;

-- สร้าง/รวมการแจ้งเตือน: เรื่องเดียวกันที่ยังไม่อ่านภายใน 10 นาทีรวมเป็นรายการเดียว
create function private.notify(p_user uuid, p_type text, p_task uuid, p_body text, p_url text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_user is null or p_user = auth.uid() then
    return;
  end if;
  select id into v_id from public.notifications
  where user_id = p_user and type = p_type and task_id is not distinct from p_task
    and read_at is null and created_at > now() - interval '10 minutes'
  order by created_at desc limit 1;
  if found then
    update public.notifications
    set count = count + 1, body = left(p_body, 300), actor_id = auth.uid(), created_at = now()
    where id = v_id;
  else
    insert into public.notifications (user_id, type, task_id, actor_id, body, url)
    values (p_user, p_type, p_task, auth.uid(), left(p_body, 300),
            coalesce(p_url, case when p_task is null then '/notifications' else '/task/' || p_task end));
  end if;
end;
$$;

create function private.notify_watchers(p_task uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  for v_user in select user_id from public.watchers where task_id = p_task loop
    perform private.notify(v_user, 'watch', p_task, p_body);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- แปลงประวัติงานเป็นการแจ้งเตือน (จุดเดียว เพิ่มช่องทางอื่นภายหลังได้)
-- ---------------------------------------------------------------------------
create function private.notify_from_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks;
  v_who text := private.person(auth.uid());
  v_title text;
begin
  select * into v_task from public.tasks where id = new.task_id;
  if not found then
    return null;
  end if;
  v_title := '"' || left(v_task.title, 80) || '"';

  case new.type
    when 'created' then
      if v_task.status = 'pending' then
        perform private.notify(v_task.owner_id, 'assigned', v_task.id, v_who || ' มอบงาน ' || v_title || ' ให้คุณ');
      end if;
    when 'owner' then
      if v_task.status = 'pending' and new.to_value is not null then
        perform private.notify(new.to_value::uuid, 'assigned', v_task.id, v_who || ' มอบงาน ' || v_title || ' ให้คุณ');
      end if;
    when 'status' then
      if new.from_value = 'pending' and new.to_value = 'todo' and auth.uid() = v_task.owner_id then
        perform private.notify(v_task.assigned_by, 'accepted', v_task.id, v_who || ' รับงาน ' || v_title || ' แล้ว');
      elsif new.to_value = 'review' then
        perform private.notify(v_task.reviewer_id, 'review_requested', v_task.id, v_who || ' ส่งตรวจ ' || v_title);
      elsif new.to_value = 'done' and v_task.parent_id is not null then
        perform private.notify((select coordinator_id from public.tasks where id = v_task.parent_id),
          'progress', v_task.parent_id, v_who || ' ทำส่วน ' || v_title || ' เสร็จแล้ว');
      end if;
      perform private.notify_watchers(v_task.id, v_title || ' เปลี่ยนเป็นสถานะใหม่');
    when 'rejected' then
      perform private.notify(v_task.assigned_by, 'rejected', v_task.id,
        v_who || ' ปฏิเสธ ' || v_title || ': ' || coalesce(new.note, ''));
    when 'postpone_requested' then
      perform private.notify(v_task.assigned_by, 'postpone_requested', v_task.id,
        v_who || ' ขอเลื่อน ' || v_title || ': ' || coalesce(new.note, ''));
    when 'postpone_accepted', 'postpone_countered' then
      perform private.notify(v_task.owner_id, 'postpone_answered', v_task.id,
        v_who || case when new.type = 'postpone_accepted' then ' ตกลงให้เลื่อน ' else ' เสนอวันอื่นสำหรับ ' end || v_title);
    when 'changes_requested' then
      perform private.notify(v_task.owner_id, 'changes_requested', v_task.id, v_who || ' ขอแก้ ' || v_title);
    when 'approved' then
      perform private.notify(v_task.owner_id, 'approved', v_task.id, v_who || ' อนุมัติ ' || v_title);
    when 'item_done', 'part_done' then
      perform private.notify(v_task.coordinator_id, 'progress', v_task.id, v_who || ' ติ๊ก ' || coalesce(new.note, '') || ' ใน ' || v_title);
    else
      null;
  end case;
  return null;
end;
$$;
create trigger task_events_notify
  after insert on public.task_events
  for each row execute function private.notify_from_event();

-- คอมเมนต์: แจ้งคนที่ถูกพูดถึง (และติดตามอัตโนมัติ) + ผู้ติดตาม
create function private.on_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_team uuid := private.task_team(new.task_id);
  v_title text := (select '"' || left(title, 80) || '"' from public.tasks where id = new.task_id);
begin
  insert into public.watchers (task_id, user_id) values (new.task_id, new.author_id) on conflict do nothing;
  foreach v_user in array new.mentions loop
    if exists (select 1 from public.team_members where team_id = v_team and user_id = v_user) then
      insert into public.watchers (task_id, user_id) values (new.task_id, v_user) on conflict do nothing;
      perform private.notify(v_user, 'mention', new.task_id,
        private.person(new.author_id) || ' พูดถึงคุณใน ' || v_title || ': ' || left(new.body, 120));
    end if;
  end loop;
  for v_user in select user_id from public.watchers where task_id = new.task_id and not (user_id = any (new.mentions)) loop
    perform private.notify(v_user, 'watch', new.task_id, private.person(new.author_id) || ' คอมเมนต์ใน ' || v_title);
  end loop;
  return null;
end;
$$;
create trigger comments_notify
  after insert on public.comments
  for each row execute function private.on_comment();

-- ---------------------------------------------------------------------------
-- งาน: สร้างได้ทั้งงานเดี่ยวและงานร่วม
-- ---------------------------------------------------------------------------
drop function public.create_task(uuid, text, uuid, date, time, smallint, text);

create function public.create_task(
  p_project_id uuid,
  p_title text,
  p_owner_id uuid default null,
  p_due_date date default null,
  p_due_time time default null,
  p_priority smallint default 4,
  p_repeat text default null,
  p_type text default 'single',
  p_parent_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_me uuid := auth.uid();
  v_project uuid := p_project_id;
  v_owner uuid := p_owner_id;
  v_parent public.tasks;
begin
  if p_parent_id is not null then
    v_parent := private.lock_task(p_parent_id);
    if v_parent.task_type <> 'split' then
      raise exception 'แตกงานย่อยได้เฉพาะงานร่วมแบบแบ่งงานย่อย' using errcode = 'check_violation';
    end if;
    v_project := v_parent.project_id;
    if p_type <> 'single' then
      raise exception 'งานย่อยต้องเป็นงานเดี่ยว' using errcode = 'check_violation';
    end if;
  end if;
  if not private.can_access_project(v_project)
     or exists (select 1 from public.projects where id = v_project and archived) then
    raise exception 'ไม่มีสิทธิ์สร้างงานในโปรเจกต์นี้' using errcode = 'insufficient_privilege';
  end if;
  if p_type not in ('single', 'split', 'together', 'checklist') then
    raise exception 'ชนิดงานไม่ถูกต้อง' using errcode = 'check_violation';
  end if;
  -- งานร่วมต้องมีผู้ประสานงาน 1 คนเสมอ (ไม่ระบุ = ฉัน)
  if p_type <> 'single' and v_owner is null then
    v_owner := v_me;
  end if;
  if v_owner is not null and not private.is_project_member(v_project, v_owner) then
    raise exception 'ผู้รับงานไม่ได้อยู่ในทีม' using errcode = 'check_violation';
  end if;

  insert into public.tasks (
    project_id, parent_id, title, owner_id, coordinator_id, task_type, status, due_date, due_time,
    priority, repeat, assigned_by, accepted_at, created_by
  ) values (
    v_project, p_parent_id, btrim(p_title), v_owner,
    case when p_type <> 'single' then v_owner end, p_type,
    case when v_owner is null then 'pool' when v_owner = v_me then 'todo' else 'pending' end,
    p_due_date, p_due_time, case when p_priority = 1 then 1 else 4 end, p_repeat,
    case when v_owner <> v_me then v_me end,
    case when v_owner = v_me then now() end,
    v_me
  ) returning id into v_id;

  if p_type in ('together', 'checklist') then
    insert into public.task_participants (task_id, user_id, role) values (v_id, v_owner, 'member');
  end if;
  insert into public.watchers (task_id, user_id) values (v_id, v_me) on conflict do nothing;
  return v_id;
end;
$$;

-- งานร่วม: ผู้รับคือผู้ประสานงาน ถ้ามอบให้คนอื่น ผู้ประสานงานเปลี่ยนตาม
create function private.sync_coordinator() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.task_type <> 'single' and new.owner_id is not null then
    new.coordinator_id := new.owner_id;
  end if;
  if new.owner_id is distinct from old.owner_id then
    new.pending_reminded_at := null;
  end if;
  return new;
end;
$$;
create trigger tasks_sync_coordinator
  before update on public.tasks
  for each row execute function private.sync_coordinator();

-- ปิดงาน: งานร่วมปิดได้เฉพาะผู้ประสานงาน แบบแบ่งงานย่อยต้องรอทุกชิ้นเสร็จ
create or replace function public.set_task_status(p_task_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if p_status is null or p_status not in ('todo', 'doing', 'review', 'done') then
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
  if p_status = 'done' and v_task.task_type <> 'single' then
    if v_task.coordinator_id is distinct from auth.uid() then
      raise exception 'เฉพาะผู้ประสานงานที่ปิดงานร่วมได้' using errcode = 'insufficient_privilege';
    end if;
    if v_task.task_type = 'split' and exists (
      select 1 from public.tasks where parent_id = v_task.id and status <> 'done' and deleted_at is null
    ) then
      raise exception 'ยังมีงานย่อยที่ยังไม่เสร็จ' using errcode = 'check_violation';
    end if;
  end if;
  if p_status = 'review' and (v_task.reviewer_id is null or v_task.status = 'done') then
    raise exception 'เลือกผู้ตรวจก่อนส่งตรวจ' using errcode = 'check_violation';
  end if;
  if p_status = 'done' and v_task.reviewer_id is not null then
    raise exception 'งานนี้มีผู้ตรวจ กดส่งตรวจแทน' using errcode = 'check_violation';
  end if;

  if p_status = 'done' then
    perform private.complete_task(v_task);
  else
    update public.tasks set status = p_status, completed_at = null where id = p_task_id;
  end if;
end;
$$;

-- แบ่งงานย่อย: ชิ้นสุดท้ายเสร็จ → งานใหญ่เสร็จเอง
create function private.close_split_parent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'done' and not exists (
    select 1 from public.tasks where parent_id = new.parent_id and status <> 'done' and deleted_at is null
  ) then
    update public.tasks set status = 'done', completed_at = now(), is_blocked = false
    where id = new.parent_id and status in ('todo', 'doing');
  end if;
  return null;
end;
$$;
create trigger tasks_close_split_parent
  after update of status on public.tasks
  for each row when (new.parent_id is not null and old.status is distinct from new.status)
  execute function private.close_split_parent();

-- ---------------------------------------------------------------------------
-- ผู้ร่วมงาน / ผู้ช่วย / ติ๊กส่วนของตัวเอง
-- ---------------------------------------------------------------------------
create function public.set_participant(p_task_id uuid, p_user_id uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if p_role is null then
    if p_user_id = v_task.coordinator_id then
      raise exception 'เอาผู้ประสานงานออกไม่ได้ มอบงานให้คนอื่นแทน' using errcode = 'check_violation';
    end if;
    delete from public.task_participants where task_id = p_task_id and user_id = p_user_id;
    return;
  end if;
  if p_role not in ('member', 'helper') then
    raise exception 'บทบาทไม่ถูกต้อง' using errcode = 'check_violation';
  end if;
  if p_role = 'member' and v_task.task_type not in ('together', 'checklist') then
    raise exception 'เพิ่มคนร่วมทำได้เฉพาะงานร่วม' using errcode = 'check_violation';
  end if;
  if not private.is_project_member(v_task.project_id, p_user_id) then
    raise exception 'คนนี้ไม่ได้อยู่ในทีม' using errcode = 'check_violation';
  end if;
  insert into public.task_participants (task_id, user_id, role) values (p_task_id, p_user_id, p_role)
  on conflict (task_id, user_id) do update set role = excluded.role;
  insert into public.watchers (task_id, user_id) values (p_task_id, p_user_id) on conflict do nothing;
  perform private.notify(p_user_id, 'assigned', p_task_id,
    private.person(auth.uid()) || case when p_role = 'helper' then ' ชวนคุณช่วยงาน "' else ' ชวนคุณร่วมงาน "' end
    || left(v_task.title, 80) || '"');
end;
$$;

-- เช็กลิสต์รายคน: ติ๊กของตัวเอง ครบทุกคน → งานเสร็จ
create function public.toggle_my_part(p_task_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
  v_done boolean;
begin
  update public.task_participants set done = not done
  where task_id = p_task_id and user_id = auth.uid() and role = 'member'
  returning done into v_done;
  if not found then
    raise exception 'คุณไม่ได้อยู่ในงานนี้' using errcode = 'insufficient_privilege';
  end if;
  insert into public.task_events (task_id, actor_id, type, note)
  values (p_task_id, auth.uid(), case when v_done then 'part_done' else 'part_undone' end, 'ส่วนของตัวเอง');
  if v_done and v_task.task_type = 'checklist' and v_task.status in ('todo', 'doing')
     and not exists (select 1 from public.task_participants where task_id = p_task_id and role = 'member' and not done) then
    update public.tasks set status = 'done', completed_at = now(), is_blocked = false where id = p_task_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- สะกิด ขอความช่วยเหลือ ช่วย
-- ---------------------------------------------------------------------------
create function public.nudge(p_task_id uuid, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if v_task.owner_id is null or v_task.owner_id = auth.uid() then
    raise exception 'งานนี้ไม่มีคนให้สะกิด' using errcode = 'check_violation';
  end if;
  begin
    insert into public.nudges (task_id, from_user, to_user, message)
    values (p_task_id, auth.uid(), v_task.owner_id, btrim(p_message));
  exception when unique_violation then
    raise exception 'วันนี้สะกิดงานนี้ไปแล้ว ลองพรุ่งนี้นะ' using errcode = 'check_violation';
  end;
  perform private.notify(v_task.owner_id, 'nudge', p_task_id,
    private.person(auth.uid()) || ': ' || left(btrim(p_message), 120) || ' ("' || left(v_task.title, 60) || '")');
end;
$$;

create function public.ask_help(p_task_id uuid, p_note text, p_target uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
  v_team uuid := private.task_team(p_task_id);
  v_user uuid;
  v_body text := private.person(auth.uid()) || ' ขอความช่วยเหลือ "' || left(v_task.title, 60) || '": ' || left(btrim(p_note), 120);
begin
  if p_target is not null and not private.is_team_member_of(v_team, p_target) then
    raise exception 'คนนี้ไม่ได้อยู่ในทีม' using errcode = 'check_violation';
  end if;
  insert into public.help_requests (team_id, task_id, requested_by, target_user, note)
  values (v_team, p_task_id, auth.uid(), p_target, btrim(p_note));
  update public.tasks set is_blocked = true where id = p_task_id;
  if p_target is not null then
    perform private.notify(p_target, 'help', p_task_id, v_body);
  else
    -- แจ้งทั้งทีมแบบไม่รบกวน: กระดิ่งอย่างเดียว
    for v_user in select user_id from public.team_members where team_id = v_team loop
      perform private.notify(v_user, 'help_team', p_task_id, v_body);
    end loop;
  end if;
end;
$$;

create function private.is_team_member_of(p_team uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where team_id = p_team and user_id = p_user);
$$;

-- ฉันช่วยได้: เป็นผู้ช่วยทันที (คำขอจากอัปเดตประจำวันที่ไม่ผูกงาน แค่ปิดคำขอ)
create function public.offer_help(p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_req public.help_requests;
begin
  select * into v_req from public.help_requests
  where id = p_request_id and not resolved and private.is_team_member(team_id) for update;
  if not found then
    raise exception 'คำขอนี้ปิดไปแล้ว' using errcode = 'check_violation';
  end if;
  update public.help_requests set resolved = true where id = p_request_id;
  if v_req.task_id is not null and auth.uid() is distinct from (select owner_id from public.tasks where id = v_req.task_id) then
    insert into public.task_participants (task_id, user_id, role) values (v_req.task_id, auth.uid(), 'helper')
    on conflict (task_id, user_id) do nothing;
    insert into public.watchers (task_id, user_id) values (v_req.task_id, auth.uid()) on conflict do nothing;
  end if;
  perform private.notify(v_req.requested_by, 'help', v_req.task_id,
    private.person(auth.uid()) || ' จะช่วยเรื่อง: ' || left(v_req.note, 120),
    case when v_req.task_id is null then '/team' end);
end;
$$;

create function public.resolve_help(p_request_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.help_requests set resolved = true
  where id = p_request_id and private.is_team_member(team_id);
$$;

-- ---------------------------------------------------------------------------
-- อัปเดตประจำวัน
-- ---------------------------------------------------------------------------
create function public.submit_daily(
  p_team_id uuid, p_yesterday text, p_today text, p_blockers text, p_away boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_blockers text := btrim(coalesce(p_blockers, ''));
  v_user uuid;
  v_body text;
begin
  if not private.is_team_member(p_team_id) then
    raise exception 'คุณไม่ได้อยู่ในทีมนี้' using errcode = 'insufficient_privilege';
  end if;
  insert into public.daily_updates (team_id, user_id, date, yesterday, today, blockers, away)
  values (p_team_id, auth.uid(), private.bkk_today(), coalesce(p_yesterday, ''), coalesce(p_today, ''), v_blockers, coalesce(p_away, false))
  on conflict (team_id, user_id, date) do update set
    yesterday = excluded.yesterday, today = excluded.today, blockers = excluded.blockers,
    away = excluded.away, updated_at = now()
  returning id into v_id;

  if v_blockers = '' then
    delete from public.help_requests where daily_update_id = v_id;
  elsif exists (select 1 from public.help_requests where daily_update_id = v_id) then
    update public.help_requests set note = v_blockers where daily_update_id = v_id;
  else
    insert into public.help_requests (team_id, daily_update_id, requested_by, note)
    values (p_team_id, v_id, auth.uid(), v_blockers);
    v_body := private.person(auth.uid()) || ' ติดขัด: ' || left(v_blockers, 120);
    for v_user in select user_id from public.team_members where team_id = p_team_id loop
      perform private.notify(v_user, 'help_team', null, v_body, '/team');
    end loop;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- งานตามเวลา (pg_cron ทุก 10 นาที): ใกล้ครบกำหนด, ยังไม่ตอบรับเกิน 24 ชม., เตือนอัปเดตประจำวัน
-- ---------------------------------------------------------------------------
create function private.run_schedules() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := private.bkk_today();
  v_now time := (now() at time zone 'Asia/Bangkok')::time;
  v_day_start timestamptz := (v_today::timestamp at time zone 'Asia/Bangkok');
  r record;
begin
  for r in
    select t.id, t.owner_id, t.title, t.due_date from public.tasks t
    where t.deleted_at is null and t.owner_id is not null and t.status not in ('done', 'pool')
      and t.due_date in (v_today, v_today + 1)
      and not exists (select 1 from public.notifications n
        where n.user_id = t.owner_id and n.task_id = t.id and n.type = 'due_soon' and n.created_at >= v_day_start)
  loop
    perform private.notify(r.owner_id, 'due_soon', r.id,
      case when r.due_date = v_today then 'ถึงกำหนดวันนี้: ' else 'ถึงกำหนดพรุ่งนี้: ' end || left(r.title, 80));
  end loop;

  for r in
    select t.id, t.owner_id, t.assigned_by, t.title from public.tasks t
    where t.status = 'pending' and t.deleted_at is null and t.pending_reminded_at is null
      and coalesce((select max(e.created_at) from public.task_events e
        where e.task_id = t.id and e.type in ('created', 'owner', 'postpone_countered')), t.created_at) < now() - interval '24 hours'
  loop
    update public.tasks set pending_reminded_at = now() where id = r.id;
    perform private.notify(r.owner_id, 'pending_reminder', r.id, 'ยังไม่ได้ตอบรับงาน "' || left(r.title, 80) || '"');
    perform private.notify(r.assigned_by, 'pending_reminder', r.id, 'ผู้รับยังไม่ได้ตอบงาน "' || left(r.title, 80) || '"');
  end loop;

  for r in
    select m.user_id, m.team_id from public.team_members m
    join public.teams t on t.id = m.team_id
    where v_now >= t.daily_time
      and not exists (select 1 from public.daily_updates d
        where d.team_id = m.team_id and d.user_id = m.user_id and d.date = v_today)
      and not exists (select 1 from public.notifications n
        where n.user_id = m.user_id and n.type = 'daily_reminder' and n.created_at >= v_day_start)
  loop
    perform private.notify(r.user_id, 'daily_reminder', null, 'ถึงเวลาอัปเดตประจำวันแล้ว ใช้ไม่ถึงนาที', '/daily');
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- ส่ง Push / อีเมล (เรียกจากเซิร์ฟเวอร์ด้วยคีย์ลับเท่านั้น)
-- ---------------------------------------------------------------------------
create function public.take_push_batch()
returns table (notification_id uuid, user_id uuid, endpoint text, p256dh text, auth text, body text, url text, unread bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_now time := (now() at time zone 'Asia/Bangkok')::time;
begin
  return query
  with ready as (
    select n.* from public.notifications n
    join public.profiles p on p.id = n.user_id
    where n.pushed_at is null and n.read_at is null and n.created_at > now() - interval '1 day'
      and n.type not in ('watch', 'help_team')
      and (n.type in ('assigned', 'postpone_requested') or coalesce(
        (select enabled from public.notification_prefs f where f.user_id = n.user_id and f.type = n.type), true))
      and not (p.quiet_start is not null and p.quiet_end is not null and case
        when p.quiet_start <= p.quiet_end then v_now between p.quiet_start and p.quiet_end
        else v_now >= p.quiet_start or v_now <= p.quiet_end end)
    for update of n skip locked
  ), marked as (
    update public.notifications n set pushed_at = now() from ready where n.id = ready.id returning n.id
  )
  select r.id, r.user_id, s.endpoint, s.p256dh, s.auth, r.body, r.url,
    (select count(*) from public.notifications u where u.user_id = r.user_id and u.read_at is null)
  from ready r join public.push_subscriptions s on s.user_id = r.user_id
  where r.id in (select id from marked);
end;
$$;

create function public.take_email_batch()
returns table (email text, bodies text[])
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with due as (
    update public.notifications n set emailed_at = now()
    where n.read_at is null and n.emailed_at is null
      and n.created_at < now() - interval '24 hours' and n.created_at > now() - interval '3 days'
      and n.type in ('assigned', 'nudge', 'help')
    returning n.user_id, n.body
  )
  select u.email::text, array_agg(d.body) from due d join auth.users u on u.id = d.user_id
  where u.email is not null group by u.email;
end;
$$;

-- ---------------------------------------------------------------------------
-- ออกจากทีม: เอาออกจากงานร่วม/ติดตามของทีมนั้นด้วย
-- ---------------------------------------------------------------------------
create or replace function private.release_tasks(p_user_id uuid, p_team_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.tasks t
  set status = 'pool', owner_id = null, assigned_by = null, accepted_at = null, proposed_due_date = null
  from public.projects p
  where p.id = t.project_id and t.owner_id = p_user_id and t.status <> 'done'
    and (p_team_id is null or p.team_id = p_team_id);

  update public.tasks t set reviewer_id = null
  from public.projects p
  where p.id = t.project_id and t.reviewer_id = p_user_id and t.status <> 'done'
    and (p_team_id is null or p.team_id = p_team_id);

  delete from public.task_participants x using public.tasks t, public.projects p
  where x.task_id = t.id and p.id = t.project_id and x.user_id = p_user_id
    and (p_team_id is null or p.team_id = p_team_id);

  delete from public.watchers x using public.tasks t, public.projects p
  where x.task_id = t.id and p.id = t.project_id and x.user_id = p_user_id
    and (p_team_id is null or p.team_id = p_team_id);
$$;

-- ---------------------------------------------------------------------------
-- สิทธิ์และ RLS
-- ---------------------------------------------------------------------------
revoke all on public.task_participants, public.watchers, public.nudges, public.daily_updates,
  public.help_requests, public.poll_options, public.poll_votes, public.notifications,
  public.notification_prefs, public.push_subscriptions from anon, authenticated;

grant select on public.task_participants, public.help_requests, public.daily_updates, public.nudges to authenticated;
grant select, insert (task_id, user_id), delete on public.watchers to authenticated;
grant select, insert (task_id, starts_at, created_by), delete on public.poll_options to authenticated;
grant select, insert (option_id, user_id), delete on public.poll_votes to authenticated;
grant select, update (read_at) on public.notifications to authenticated;
grant select, insert (user_id, type, enabled), update (enabled), delete on public.notification_prefs to authenticated;
grant select, insert (user_id, endpoint, p256dh, auth), delete on public.push_subscriptions to authenticated;
grant insert (task_id, author_id, body, mentions) on public.comments to authenticated;

alter table public.task_participants enable row level security;
alter table public.watchers enable row level security;
alter table public.nudges enable row level security;
alter table public.daily_updates enable row level security;
alter table public.help_requests enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.push_subscriptions enable row level security;

create policy participants_select on public.task_participants for select to authenticated
  using (private.can_access_task(task_id));
create policy watchers_select on public.watchers for select to authenticated
  using (private.can_access_task(task_id));
create policy watchers_insert on public.watchers for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_access_task(task_id));
create policy watchers_delete on public.watchers for delete to authenticated
  using (user_id = (select auth.uid()));
-- สะกิดเป็นข้อความส่วนตัว: เห็นเฉพาะผู้ส่งและผู้รับ
create policy nudges_select on public.nudges for select to authenticated
  using ((select auth.uid()) in (from_user, to_user));
create policy daily_select on public.daily_updates for select to authenticated
  using (private.is_team_member(team_id));
create policy help_select on public.help_requests for select to authenticated
  using (private.is_team_member(team_id));
create policy poll_options_select on public.poll_options for select to authenticated
  using (private.can_access_task(task_id));
create policy poll_options_insert on public.poll_options for insert to authenticated
  with check (created_by = (select auth.uid()) and private.can_access_task(task_id));
create policy poll_options_delete on public.poll_options for delete to authenticated
  using (private.can_access_task(task_id));
create policy poll_votes_select on public.poll_votes for select to authenticated
  using (exists (select 1 from public.poll_options o where o.id = option_id and private.can_access_task(o.task_id)));
create policy poll_votes_insert on public.poll_votes for insert to authenticated
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.poll_options o where o.id = option_id and private.can_access_task(o.task_id)));
create policy poll_votes_delete on public.poll_votes for delete to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_read on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy prefs_own on public.notification_prefs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- คอมเมนต์ใส่ mentions ได้เฉพาะคนในทีม (ตรวจซ้ำใน trigger) ผู้เขียนต้องเป็นตัวเอง (policy เดิม)

revoke execute on all functions in schema private from public;
grant execute on function private.can_access_project(uuid), private.can_access_task(uuid),
  private.is_team_member(uuid), private.is_team_admin(uuid), private.shares_team_with(uuid) to authenticated;

revoke execute on function
  public.create_task(uuid, text, uuid, date, time, smallint, text, text, uuid),
  public.set_participant(uuid, uuid, text), public.toggle_my_part(uuid), public.nudge(uuid, text),
  public.ask_help(uuid, text, uuid), public.offer_help(uuid), public.resolve_help(uuid),
  public.submit_daily(uuid, text, text, text, boolean),
  public.take_push_batch(), public.take_email_batch()
from public, anon;
grant execute on function
  public.create_task(uuid, text, uuid, date, time, smallint, text, text, uuid),
  public.set_participant(uuid, uuid, text), public.toggle_my_part(uuid), public.nudge(uuid, text),
  public.ask_help(uuid, text, uuid), public.offer_help(uuid), public.resolve_help(uuid),
  public.submit_daily(uuid, text, text, text, boolean)
to authenticated;
-- take_push_batch / take_email_batch: เฉพาะ service_role (คีย์ลับฝั่งเซิร์ฟเวอร์)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.take_push_batch(), public.take_email_batch() to service_role';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Realtime และตั้งเวลา (มีเฉพาะบน Supabase จริง)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.tasks, public.comments, public.notifications,
      public.checklist_items, public.task_participants, public.daily_updates, public.help_requests;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('team-tasks-schedules', '*/10 * * * *', 'select private.run_schedules()');
  end if;
end $$;
