-- ปรับกติกาตามคู่มือฉบับ 27 พ.ย. 2026
-- ความสำคัญเหลือ ปกติ/สูง, ปฏิเสธแล้วเข้ากองกลาง, ขอเลื่อนต้องมีเหตุผลและผู้มอบเสนอวันอื่นได้,
-- ใครก็ลบงานได้แบบกู้คืนได้ และทุกการแก้ไข/ลบลงประวัติ

-- ---------------------------------------------------------------------------
-- ความสำคัญ: 1 = สูง, 4 = ปกติ
-- ---------------------------------------------------------------------------
update public.tasks set priority = 1 where priority in (2, 3);
alter table public.tasks drop constraint tasks_priority_check;
alter table public.tasks add constraint tasks_priority_check check (priority in (1, 4));

-- ---------------------------------------------------------------------------
-- ลบแบบกู้คืนได้
-- ---------------------------------------------------------------------------
alter table public.tasks
  add column deleted_at timestamptz,
  add column deleted_by uuid references public.profiles (id) on delete set null;

drop policy tasks_delete on public.tasks;
revoke delete on public.tasks from authenticated;

drop policy tasks_update on public.tasks;
create policy tasks_update on public.tasks for update to authenticated
  using (deleted_at is null and private.can_access_project(project_id))
  with check (private.can_access_project(project_id));

-- ฟังก์ชันเปลี่ยนสถานะ/เจ้าของต้องไม่แตะงานที่ถูกลบ
create or replace function private.lock_task(p_task_id uuid) returns public.tasks
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks;
begin
  select * into v_task from public.tasks
  where id = p_task_id and deleted_at is null and private.can_access_project(project_id)
  for update;
  if not found then
    raise exception 'ไม่พบงาน' using errcode = 'insufficient_privilege';
  end if;
  return v_task;
end;
$$;

create function public.delete_task(p_task_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  update public.tasks set deleted_at = now(), deleted_by = auth.uid() where id = v_task.id;
  insert into public.task_events (task_id, actor_id, type) values (v_task.id, auth.uid(), 'deleted');
end;
$$;

create function public.restore_task(p_task_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.tasks set deleted_at = null, deleted_by = null
  where id = p_task_id and deleted_at is not null and private.can_access_project(project_id);
  if not found then
    raise exception 'ไม่พบงานที่ลบไว้' using errcode = 'insufficient_privilege';
  end if;
  insert into public.task_events (task_id, actor_id, type) values (p_task_id, auth.uid(), 'restored');
end;
$$;

-- ---------------------------------------------------------------------------
-- ประวัติ: บันทึกการแก้เนื้อหาด้วย
-- ---------------------------------------------------------------------------
create or replace function private.log_task_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.task_events (task_id, actor_id, type, to_value)
    values (new.id, auth.uid(), 'created', new.status);
    return null;
  end if;
  insert into public.task_events (task_id, actor_id, type, from_value, to_value)
  select new.id, auth.uid(), c.type, c.old_value, c.new_value
  from (values
    ('status', old.status, new.status),
    ('owner', old.owner_id::text, new.owner_id::text),
    ('due_date', old.due_date::text, new.due_date::text),
    ('due_time', old.due_time::text, new.due_time::text),
    ('deadline', old.deadline::text, new.deadline::text),
    ('title', old.title, new.title),
    ('priority', old.priority::text, new.priority::text),
    ('labels', array_to_string(old.labels, ', '), array_to_string(new.labels, ', ')),
    ('repeat', old.repeat, new.repeat),
    ('blocked', old.is_blocked::text, new.is_blocked::text),
    ('description', md5(old.description), md5(new.description))
  ) as c(type, old_value, new_value)
  where c.old_value is distinct from c.new_value;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- ปฏิเสธ → กองกลาง / ขอเลื่อนต้องมีเหตุผล
-- ---------------------------------------------------------------------------
create or replace function public.respond_task(
  p_task_id uuid, p_action text, p_reason text default null, p_date date default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
  v_reason text := left(btrim(coalesce(p_reason, '')), 500);
begin
  if v_task.status <> 'pending' or v_task.owner_id is distinct from auth.uid() then
    raise exception 'เฉพาะผู้รับงานที่รอตอบรับเท่านั้น' using errcode = 'insufficient_privilege';
  end if;

  if p_action = 'accept' then
    update public.tasks set status = 'todo', accepted_at = now(), proposed_due_date = null
    where id = p_task_id;

  elsif p_action = 'reject' then
    if v_reason = '' then
      raise exception 'ใส่เหตุผลที่ปฏิเสธก่อน' using errcode = 'check_violation';
    end if;
    insert into public.task_events (task_id, actor_id, type, note)
    values (p_task_id, auth.uid(), 'rejected', v_reason);
    -- assigned_by คงไว้ เพื่อแจ้งผู้มอบได้ภายหลัง
    update public.tasks
    set owner_id = null, status = 'pool', accepted_at = null, proposed_due_date = null
    where id = p_task_id;

  elsif p_action = 'postpone' then
    if p_date is null then
      raise exception 'เลือกวันใหม่ที่เสนอก่อน' using errcode = 'check_violation';
    end if;
    if v_reason = '' then
      raise exception 'ใส่เหตุผลที่ขอเลื่อนสั้นๆ ก่อน' using errcode = 'check_violation';
    end if;
    insert into public.task_events (task_id, actor_id, type, from_value, to_value, note)
    values (p_task_id, auth.uid(), 'postpone_requested', v_task.due_date::text, p_date::text, v_reason);
    update public.tasks set proposed_due_date = p_date where id = p_task_id;

  else
    raise exception 'คำสั่งไม่ถูกต้อง' using errcode = 'check_violation';
  end if;
end;
$$;

-- ผู้มอบ: ยอมรับวันที่ขอ (ถือว่ารับงานแล้ว) หรือเสนอวันอื่น (ผู้รับยังต้องตอบ)
drop function public.answer_postpone(uuid, boolean);

create function public.answer_postpone(p_task_id uuid, p_accept boolean, p_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if v_task.status <> 'pending' or v_task.proposed_due_date is null
     or v_task.assigned_by is distinct from auth.uid() then
    raise exception 'เฉพาะผู้มอบงานเท่านั้น' using errcode = 'insufficient_privilege';
  end if;
  if p_accept then
    insert into public.task_events (task_id, actor_id, type, to_value)
    values (p_task_id, auth.uid(), 'postpone_accepted', v_task.proposed_due_date::text);
    update public.tasks
    set due_date = proposed_due_date, proposed_due_date = null, status = 'todo', accepted_at = now()
    where id = p_task_id;
  else
    if p_date is null then
      raise exception 'เลือกวันที่จะเสนอกลับก่อน' using errcode = 'check_violation';
    end if;
    insert into public.task_events (task_id, actor_id, type, to_value)
    values (p_task_id, auth.uid(), 'postpone_countered', p_date::text);
    update public.tasks set due_date = p_date, proposed_due_date = null where id = p_task_id;
  end if;
end;
$$;

create or replace function public.claim_task(p_task_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id); -- ล็อกแถว: คนที่ส่งก่อนได้
begin
  if v_task.status <> 'pool' then
    raise exception 'มีคนหยิบไปแล้ว' using errcode = 'check_violation';
  end if;
  update public.tasks
  set owner_id = auth.uid(), status = 'todo', assigned_by = null, accepted_at = now()
  where id = p_task_id;
end;
$$;

revoke execute on function public.delete_task(uuid), public.restore_task(uuid),
  public.answer_postpone(uuid, boolean, date) from public, anon;
grant execute on function public.delete_task(uuid), public.restore_task(uuid),
  public.answer_postpone(uuid, boolean, date) to authenticated;
