-- รันไฟล์นี้ไฟล์เดียวใน Supabase SQL Editor (รวม 2 migration ที่ยังไม่ได้รัน)
--   20261128010000_attachments.sql + 20261128020000_attachment_history.sql
-- เขียนให้รันซ้ำได้ ไม่ error ถ้าบางส่วนเคยรันไปแล้ว

-- ---------------------------------------------------------------------------
-- ไฟล์แนบ: Storage bucket ส่วนตัว path "<task_id>/<ชื่อไฟล์>" สิทธิ์ตามสมาชิกทีมของงาน
-- ---------------------------------------------------------------------------
create or replace function private.task_from_path(p_name text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create or replace function private.can_access_attachment(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_access_task(private.task_from_path(p_name));
$$;

revoke execute on function private.task_from_path(text), private.can_access_attachment(text) from public;
grant execute on function private.task_from_path(text), private.can_access_attachment(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 10485760)
on conflict (id) do nothing;

drop policy if exists attachments_select on storage.objects;
drop policy if exists attachments_insert on storage.objects;
drop policy if exists attachments_delete on storage.objects;
create policy attachments_select on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and private.can_access_attachment(name));
create policy attachments_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and private.can_access_attachment(name));
create policy attachments_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and private.can_access_attachment(name));

-- ---------------------------------------------------------------------------
-- ประวัติงาน: บันทึกการแนบ/ลบไฟล์
-- ---------------------------------------------------------------------------
create or replace function public.log_attachment(p_task_id uuid, p_added boolean, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_access_task(p_task_id) then
    raise exception 'ไม่พบงาน' using errcode = 'insufficient_privilege';
  end if;
  insert into public.task_events (task_id, actor_id, type, note)
  values (p_task_id, auth.uid(), case when p_added then 'file_added' else 'file_removed' end, left(btrim(p_name), 200));
end;
$$;

revoke execute on function public.log_attachment(uuid, boolean, text) from public, anon;
grant execute on function public.log_attachment(uuid, boolean, text) to authenticated;

-- ให้หน้าเว็บเห็นฟังก์ชันใหม่ทันที
notify pgrst, 'reload schema';
