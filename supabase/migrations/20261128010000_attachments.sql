-- ไฟล์แนบในงาน: เก็บใน Supabase Storage (bucket ส่วนตัว) ที่ path "<task_id>/<ชื่อไฟล์>"
-- สิทธิ์ตามงาน: สมาชิกทีมของงานนั้นอ่าน เพิ่ม ลบได้ คนนอกทีมทำอะไรไม่ได้

create function private.task_from_path(p_name text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create function private.can_access_attachment(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_access_task(private.task_from_path(p_name));
$$;

revoke execute on function private.task_from_path(text), private.can_access_attachment(text) from public;
grant execute on function private.task_from_path(text), private.can_access_attachment(text) to authenticated;

-- มีเฉพาะบน Supabase จริง
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('attachments', 'attachments', false, 10485760)
    on conflict (id) do nothing;

    execute $p$create policy attachments_select on storage.objects for select to authenticated
      using (bucket_id = 'attachments' and private.can_access_attachment(name))$p$;
    execute $p$create policy attachments_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'attachments' and private.can_access_attachment(name))$p$;
    execute $p$create policy attachments_delete on storage.objects for delete to authenticated
      using (bucket_id = 'attachments' and private.can_access_attachment(name))$p$;
  end if;
end $$;
