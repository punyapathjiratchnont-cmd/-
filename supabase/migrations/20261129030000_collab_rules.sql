-- งานร่วม: โน้ตร่วม (ทำพร้อมกัน) + คนที่ไม่ใช่ผู้ประสานงานแก้ได้เฉพาะส่วนตัวเอง
-- + เปลี่ยนผู้ประสานงานได้เมื่อคนเดิมยินยอม (รันซ้ำได้)

alter table public.tasks add column if not exists shared_note text not null default ''
  constraint tasks_shared_note check (char_length(shared_note) <= 5000);

-- ผู้ประสานงานยังอยู่ในทีม และผู้เรียกไม่ใช่เขา = ต้องขออนุญาต (ระบบเบื้องหลังไม่มี auth.uid() จึงผ่าน)
create or replace function private.not_coordinator(p_task public.tasks) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_task.task_type <> 'single'
    and auth.uid() is not null
    and p_task.coordinator_id is not null
    and p_task.coordinator_id <> auth.uid()
    and private.is_project_member(p_task.project_id, p_task.coordinator_id);
$$;

-- แก้เนื้อหา ลบ/กู้คืน หรือเปลี่ยนผู้รับ (= ผู้ประสานงาน) ของงานร่วม ได้เฉพาะผู้ประสานงาน
create or replace function private.guard_shared_task() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.not_coordinator(old) then return new; end if;
  if new.owner_id is distinct from old.owner_id then
    raise exception 'เปลี่ยนผู้ประสานงานได้เมื่อผู้ประสานงานคนเดิมยินยอม กด "ขอเป็นผู้ประสานงาน" แทน'
      using errcode = 'insufficient_privilege';
  end if;
  if (new.title, new.description, new.due_date, new.due_time, new.deadline, new.priority, new.labels, new.repeat, new.deleted_at, new.reviewer_id)
     is distinct from
     (old.title, old.description, old.due_date, old.due_time, old.deadline, old.priority, old.labels, old.repeat, old.deleted_at, old.reviewer_id) then
    raise exception 'งานร่วมนี้แก้ได้เฉพาะผู้ประสานงาน คุณแก้ได้เฉพาะส่วนของตัวเอง' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_guard_shared on public.tasks;
create trigger tasks_guard_shared before update on public.tasks
  for each row execute function private.guard_shared_task();

-- เพิ่ม/เอาคนออก: ผู้ประสานงานจัดการได้ทุกคน คนอื่นจัดการได้เฉพาะตัวเอง (เข้าช่วย/ถอนตัว)
create or replace function private.guard_participants() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks;
  v_user uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
begin
  select * into v_task from public.tasks where id = case when tg_op = 'DELETE' then old.task_id else new.task_id end;
  if v_task.id is not null and private.not_coordinator(v_task) and v_user <> auth.uid() then
    raise exception 'เพิ่มหรือเอาคนอื่นออกจากงานร่วมได้เฉพาะผู้ประสานงาน' using errcode = 'insufficient_privilege';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
drop trigger if exists task_participants_guard on public.task_participants;
create trigger task_participants_guard before insert or update of role or delete on public.task_participants
  for each row execute function private.guard_participants();

-- แบ่งงานย่อย: ผู้ประสานงานเป็นคนแตกงานย่อยและมอบให้แต่ละคน
create or replace function private.guard_split_child() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_parent public.tasks;
begin
  if new.parent_id is null then return new; end if;
  select * into v_parent from public.tasks where id = new.parent_id;
  if private.not_coordinator(v_parent) then
    raise exception 'ผู้ประสานงานเป็นคนแตกงานย่อย' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_guard_split_child on public.tasks;
create trigger tasks_guard_split_child before insert on public.tasks
  for each row execute function private.guard_split_child();

-- โน้ตร่วม: ผู้ประสานงานและผู้ร่วมงานแก้ได้ ลงประวัติทุกครั้ง
create or replace function public.set_shared_note(p_task_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if v_task.coordinator_id is distinct from auth.uid() and not exists (
    select 1 from public.task_participants where task_id = p_task_id and user_id = auth.uid()
  ) then
    raise exception 'แก้โน้ตร่วมได้เฉพาะผู้ร่วมงาน' using errcode = 'insufficient_privilege';
  end if;
  update public.tasks set shared_note = left(coalesce(p_note, ''), 5000) where id = p_task_id;
  insert into public.task_events (task_id, actor_id, type) values (p_task_id, auth.uid(), 'note');
end;
$$;

-- ขอเป็นผู้ประสานงาน: แจ้งคนเดิม คนเดิมกดส่งต่อ (มอบงาน) เมื่อยินยอม
create or replace function public.request_coordinator(p_task_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if v_task.task_type = 'single' or v_task.coordinator_id is null or v_task.coordinator_id = auth.uid() then
    raise exception 'ขอเป็นผู้ประสานงานได้เฉพาะงานร่วมที่คนอื่นประสานอยู่' using errcode = 'check_violation';
  end if;
  insert into public.task_events (task_id, actor_id, type) values (p_task_id, auth.uid(), 'coordinator_request');
  perform private.notify(v_task.coordinator_id, 'coordinator_request', p_task_id,
    private.person(auth.uid()) || ' ขอเป็นผู้ประสานงาน "' || left(v_task.title, 80) || '" ถ้ายินยอม มอบงานให้เขาได้เลย');
end;
$$;

revoke execute on function public.set_shared_note(uuid, text), public.request_coordinator(uuid) from public, anon;
grant execute on function public.set_shared_note(uuid, text), public.request_coordinator(uuid) to authenticated;
revoke execute on function private.not_coordinator(public.tasks) from public;
