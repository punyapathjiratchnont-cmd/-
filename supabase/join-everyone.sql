-- รันครั้งเดียวใน SQL Editor: ดึงทุกบัญชีที่สมัครเสร็จแล้วแต่ยังไม่มีทีม เข้าทีมหลัก
-- ผลลัพธ์ด้านล่างคือรายชื่อสมาชิกทั้งหมด ตรวจดูว่าไม่มีคนที่ไม่รู้จัก
do $$
declare
  v_team uuid;
begin
  select id into v_team from public.teams order by created_at limit 1;
  if v_team is null then
    insert into public.teams (name) values ('ทีมของเรา') returning id into v_team;
  end if;

  insert into public.team_members (team_id, user_id)
  select v_team, p.id from public.profiles p
  where p.onboarded_at is not null
    and not exists (select 1 from public.team_members m where m.user_id = p.id)
  on conflict (team_id, user_id) do nothing;

  -- ทีมต้องมีผู้ดูแลอย่างน้อย 1 คน: ถ้ายังไม่มี ให้บัญชีที่เก่าที่สุดเป็น
  if not exists (select 1 from public.team_members where team_id = v_team and is_admin) then
    update public.team_members set is_admin = true
    where id = (
      select m.id from public.team_members m
      join public.profiles p on p.id = m.user_id
      where m.team_id = v_team
      order by p.created_at limit 1
    );
  end if;
end $$;

select p.display_name, u.email, m.is_admin, t.name as team
from public.team_members m
join public.profiles p on p.id = m.user_id
join auth.users u on u.id = m.user_id
join public.teams t on t.id = m.team_id
order by m.created_at;
