-- ประวัติงาน: บันทึกการแนบ/ลบไฟล์ (Storage สร้าง trigger เองไม่ได้ จึงให้หน้าเว็บเรียกหลังอัปโหลด/ลบสำเร็จ)
create function public.log_attachment(p_task_id uuid, p_added boolean, p_name text) returns void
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
