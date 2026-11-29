-- แจ้งเตือนชุดเดียว: ทุกเหตุการณ์เขียนลง notifications ก่อนเสมอ (Push / อีเมล / ช่องทางอื่นอ่านจากตารางนี้) (รันซ้ำได้)
-- เพิ่มเหตุการณ์ของ To-do, ปฏิทิน และเตือนเจ้าของโปรเจกต์ ที่เดิมคำนวณบนหน้าจอ

-- อ้างถึงสิ่งที่ไม่ใช่งานในตาราง tasks (งาน To-do, ปฏิทิน, โปรเจกต์) ใช้รวมเรื่องเดียวกัน
alter table public.notifications add column if not exists ref_id uuid;
create index if not exists notifications_ref_idx on public.notifications (user_id, type, ref_id) where read_at is null;

-- เหมือน private.notify แต่ผูกกับ ref_id: เรื่องเดียวกันที่ยังไม่อ่านภายใน 10 นาทีรวมเป็นแถวเดียว ไม่แจ้งตัวเอง
create or replace function private.notify_ref(p_user uuid, p_type text, p_ref uuid, p_body text, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_user is null or p_user = auth.uid() then return; end if;
  select id into v_id from public.notifications
  where user_id = p_user and type = p_type and ref_id is not distinct from p_ref
    and read_at is null and created_at > now() - interval '10 minutes'
  order by created_at desc limit 1;
  if found then
    update public.notifications set count = count + 1, body = left(p_body, 300), actor_id = auth.uid(), created_at = now() where id = v_id;
  else
    insert into public.notifications (user_id, type, ref_id, actor_id, body, url)
    values (p_user, p_type, p_ref, auth.uid(), left(p_body, 300), p_url);
  end if;
end;
$$;
revoke execute on function private.notify_ref(uuid, text, uuid, text, text) from public;

-- To-do: มีคนใส่ชื่อเราในงาน (รับเองไม่แจ้ง)
create or replace function private.todo_assigned_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_title text;
begin
  if new.added_by is null or new.added_by = new.user_id then return null; end if;
  select left(title, 80) into v_title from public.team_todos where id = new.todo_id;
  perform private.notify_ref(new.user_id, 'assigned', new.todo_id, private.person(new.added_by) || ' ให้งานคุณ: ' || v_title, '/todo');
  return null;
end;
$$;
drop trigger if exists todo_assignees_notice on public.todo_assignees;
create trigger todo_assignees_notice after insert on public.todo_assignees
  for each row execute function private.todo_assigned_notice();

-- To-do: มีงานกลางใหม่ แจ้งทุกคนในทีม
create or replace function private.todo_central_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  if not new.central then return null; end if;
  for v_user in select user_id from public.team_members where team_id = new.team_id loop
    perform private.notify_ref(v_user, 'central', new.id, private.person(new.created_by) || ' สร้างงานกลาง: ' || left(new.title, 80), '/todo');
  end loop;
  return null;
end;
$$;
drop trigger if exists team_todos_central_notice on public.team_todos;
create trigger team_todos_central_notice after insert on public.team_todos
  for each row execute function private.todo_central_notice();

-- ปฏิทิน: มีคนเพิ่มกำหนดการ แจ้งเพื่อนในทีม
create or replace function private.checkpoint_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  v_user uuid;
begin
  select team_id into v_team from public.team_goals where id = new.goal_id;
  for v_user in select user_id from public.team_members where team_id = v_team loop
    perform private.notify_ref(v_user, 'calendar', new.id,
      private.person(new.created_by) || ' เพิ่มลงปฏิทิน: ' || left(new.title, 80) || ' (' || to_char(new.due_date, 'DD/MM') || ')', '/my');
  end loop;
  return null;
end;
$$;
drop trigger if exists checkpoints_notice on public.checkpoints;
create trigger checkpoints_notice after insert on public.checkpoints
  for each row execute function private.checkpoint_notice();

-- งานตั้งเวลา: กำหนดการวันนี้ (ครั้งเดียวต่อรายการ) และเตือนเจ้าของโปรเจกต์ให้อัปเดต (ครั้งเดียวต่อรอบ)
create or replace function private.run_plan_schedules() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  r record;
begin
  for r in
    select c.id, c.title, m.user_id from public.checkpoints c
    join public.team_goals g on g.id = c.goal_id
    join public.team_members m on m.team_id = g.team_id
    where c.due_date = v_today and c.done_at is null
      and not exists (select 1 from public.notifications n where n.user_id = m.user_id and n.type = 'calendar_today' and n.ref_id = c.id)
  loop
    insert into public.notifications (user_id, type, ref_id, body, url)
    values (r.user_id, 'calendar_today', r.id, 'วันนี้ในปฏิทิน: ' || left(r.title, 80), '/my');
  end loop;

  for r in
    select p.id, p.name, p.owner_id,
      greatest(p.created_at, coalesce((select max(u.created_at) from public.project_updates u where u.project_id = p.id), p.created_at)) as last_update,
      p.update_every_days
    from public.projects p
    where p.owner_id is not null and not p.archived and p.status in ('planning', 'doing')
  loop
    if r.last_update < now() - make_interval(days => r.update_every_days) and not exists (
      select 1 from public.notifications n
      where n.user_id = r.owner_id and n.type = 'project_update' and n.ref_id = r.id and n.created_at > r.last_update
    ) then
      insert into public.notifications (user_id, type, ref_id, body, url)
      values (r.owner_id, 'project_update', r.id,
              'ถึงเวลาอัปเดตโปรเจกต์ "' || left(r.name, 80) || '" (ไม่มีอัปเดตเกิน ' || r.update_every_days || ' วัน)', '/goals/' || r.id);
    end if;
  end loop;
end;
$$;
revoke execute on function private.run_plan_schedules() from public;

-- อีเมลสรุป: เฉพาะเรื่องสำคัญที่ไม่อ่านเกิน 24 ชม.
create or replace function public.take_email_batch()
returns table (email text, bodies text[])
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with due as (
    update public.notifications n set emailed_at = now()
    where n.read_at is null and n.emailed_at is null
      and n.created_at < now() - interval '24 hours' and n.created_at > now() - interval '3 days'
      and n.type in ('assigned', 'postpone_requested', 'review_requested', 'changes_requested', 'nudge', 'help', 'mention')
    returning n.user_id, n.body
  )
  select u.email::text, array_agg(d.body) from due d join auth.users u on u.id = d.user_id
  where u.email is not null group by u.email;
end;
$$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('team-plan-schedules', '*/10 * * * *', 'select private.run_plan_schedules()');
  end if;
end $$;

-- งานที่ติดตามเคลื่อนไหวส่ง Push ได้ด้วย (ปิดได้ในหน้าตั้งค่า) — ถูกมอบงาน/ขอเลื่อนยังปิดไม่ได้
create or replace function public.take_push_batch()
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
      and n.type <> 'help_team'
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
