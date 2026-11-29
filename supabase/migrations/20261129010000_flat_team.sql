-- ทีมแบนราบ: ทุกคนสิทธิ์เท่ากัน ไม่มีผู้ดูแล + ออกจากทีมแล้วงานกลับกองกลางและแจ้งทีม (รันซ้ำได้)

-- policy เดิมที่เช็ก "ผู้ดูแล" ทั้งหมด (จัดการสมาชิก ตั้งค่า/ลบทีม) เปิดให้สมาชิกทุกคน
create or replace function private.is_team_admin(p_team_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_team_member(p_team_id);
$$;

-- ไม่ต้องเหลือผู้ดูแลแล้ว
drop trigger if exists team_members_keep_admin on public.team_members;

-- ออกจากทีม: งาน To-do ที่ไม่เหลือคนทำกลับเป็นงานกลาง แล้วแจ้งเพื่อนที่ยังอยู่
-- (ชื่อ trigger ขึ้นต้นตัวหลัง "team_members_drop_todos" จึงทำงานหลังถอดชื่อออกจากงานแล้ว)
create or replace function private.member_left_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_count int;
  v_member uuid;
begin
  -- ทั้งทีมกำลังถูกลบ: ไม่ต้องทำอะไร
  if not exists (select 1 from public.teams where id = old.team_id) then return null; end if;

  update public.team_todos t set central = true
  where t.team_id = old.team_id and t.done_at is null and not t.central
    and not exists (select 1 from public.todo_assignees a where a.todo_id = t.id);
  get diagnostics v_count = row_count;

  select display_name into v_name from public.profiles where id = old.user_id;
  for v_member in select user_id from public.team_members where team_id = old.team_id loop
    insert into public.notifications (user_id, type, actor_id, body, url)
    values (v_member, 'member_left', null,
            coalesce(v_name, 'สมาชิก') || ' ออกจากทีมแล้ว'
              || case when v_count > 0 then ' งานค้าง ' || v_count || ' งานกลับไปเป็นงานกลาง' else '' end,
            '/todo');
  end loop;
  return null;
end;
$$;
drop trigger if exists team_members_left_notice on public.team_members;
create trigger team_members_left_notice after delete on public.team_members
  for each row execute function private.member_left_notice();
