-- ตรวจงาน: เลขรอบในประวัติ ความคิดเห็นตอนอนุมัติ และเตือนผู้ตรวจครั้งเดียวเมื่อเกิน 48 ชม. (รันซ้ำได้)

alter table public.tasks add column if not exists review_reminded_at timestamptz;

-- รอบที่ = จำนวนครั้งที่เคยขอแก้ + 1 (เก็บใน to_value ของประวัติ)
create or replace function public.review_task(p_task_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
  v_note text := left(btrim(coalesce(p_note, '')), 500);
  v_round int;
begin
  if v_task.status <> 'review' or v_task.reviewer_id is distinct from auth.uid() then
    raise exception 'เฉพาะผู้ตรวจของงานที่รอตรวจเท่านั้น' using errcode = 'insufficient_privilege';
  end if;
  select count(*) + 1 into v_round from public.task_events where task_id = p_task_id and type = 'changes_requested';

  if p_approve then
    insert into public.task_events (task_id, actor_id, type, to_value, note)
    values (p_task_id, auth.uid(), 'approved', v_round::text, nullif(v_note, ''));
    if v_note <> '' then
      insert into public.comments (task_id, author_id, body) values (p_task_id, auth.uid(), v_note);
    end if;
    perform private.complete_task(v_task);
  else
    if v_note = '' then
      raise exception 'บอกสั้นๆ ว่าต้องแก้อะไร' using errcode = 'check_violation';
    end if;
    insert into public.task_events (task_id, actor_id, type, to_value, note)
    values (p_task_id, auth.uid(), 'changes_requested', v_round::text, v_note);
    insert into public.comments (task_id, author_id, body) values (p_task_id, auth.uid(), v_note);
    update public.tasks set status = 'doing' where id = p_task_id;
  end if;
end;
$$;

-- ส่งตรวจรอบใหม่ = เริ่มนับเวลาเตือนใหม่
create or replace function private.reset_review_reminder() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'review' and old.status is distinct from 'review' then
    new.review_reminded_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_reset_review_reminder on public.tasks;
create trigger tasks_reset_review_reminder before update of status on public.tasks
  for each row execute function private.reset_review_reminder();

create or replace function private.remind_reviews() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in
    select t.id, t.reviewer_id, t.title from public.tasks t
    where t.status = 'review' and t.reviewer_id is not null and t.deleted_at is null and t.review_reminded_at is null
      and (select max(e.created_at) from public.task_events e
           where e.task_id = t.id and e.type = 'status' and e.to_value = 'review') < now() - interval '48 hours'
    for update skip locked
  loop
    update public.tasks set review_reminded_at = now() where id = r.id;
    perform private.notify(r.reviewer_id, 'review_reminder', r.id, 'งานรอคุณตรวจเกิน 2 วันแล้ว: ' || left(r.title, 80));
  end loop;
end;
$$;
revoke execute on function private.remind_reviews() from public;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('team-review-reminders', '*/10 * * * *', 'select private.remind_reviews()');
  end if;
end $$;
