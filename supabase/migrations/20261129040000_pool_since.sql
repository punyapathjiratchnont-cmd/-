-- กองกลาง: จำเวลาที่งานเข้ากองกลางล่าสุด (เตือนงานค้างเกิน 7 วันในภาพรวมทีม) (รันซ้ำได้)
alter table public.tasks add column if not exists pool_since timestamptz;

create or replace function private.track_pool_since() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'pool' then
    if tg_op = 'INSERT' or old.status is distinct from 'pool' then
      new.pool_since := now();
    end if;
  else
    new.pool_since := null;
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_track_pool_since on public.tasks;
create trigger tasks_track_pool_since before insert or update of status on public.tasks
  for each row execute function private.track_pool_since();

-- งานเดิมในกองกลาง: ใช้เวลาเปลี่ยนสถานะเป็นกองกลางครั้งล่าสุด (ไม่มีก็ใช้วันสร้าง)
update public.tasks t set pool_since = coalesce(
  (select max(e.created_at) from public.task_events e where e.task_id = t.id and e.type = 'status' and e.to_value = 'pool'),
  t.created_at)
where t.status = 'pool' and t.pool_since is null;
