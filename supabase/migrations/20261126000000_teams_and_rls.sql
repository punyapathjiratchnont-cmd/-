-- ขั้นที่ 1: โปรไฟล์ ทีม สมาชิก คำเชิญ โปรเจกต์ และ Row Level Security
-- หลัก: เห็นและแก้ได้เฉพาะทีมที่ตัวเองเป็นสมาชิก (ตรวจผ่าน team_members)
-- ผู้ดูแล (is_admin) มีสิทธิ์เพิ่มแค่จัดการสมาชิก ตั้งค่า/ลบทีม — ไม่มีสิทธิ์เหนือเรื่องงาน

-- ฟังก์ชันช่วยอยู่ใน schema ที่ไม่เปิดผ่าน API
create schema if not exists private;

-- ---------------------------------------------------------------------------
-- ตาราง
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  unique (team_id, user_id)
);
create index team_members_user_id_idx on public.team_members (user_id);

create table public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and position('@' in email) > 1),
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (team_id, email)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  require_review boolean not null default false, -- ใช้จริงในเวอร์ชัน 2
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index projects_team_id_idx on public.projects (team_id);

-- ---------------------------------------------------------------------------
-- ฟังก์ชันตรวจสิทธิ์ (security definer เพื่อไม่ให้ policy ของ team_members เรียกตัวเองวนไป)
-- ---------------------------------------------------------------------------
create function private.is_team_member(p_team_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team_id and user_id = (select auth.uid())
  );
$$;

create function private.is_team_admin(p_team_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team_id and user_id = (select auth.uid()) and is_admin
  );
$$;

create function private.shares_team_with(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.team_members mine
    join public.team_members theirs on theirs.team_id = mine.team_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
  );
$$;

-- ---------------------------------------------------------------------------
-- Trigger
-- ---------------------------------------------------------------------------
-- สมัครใหม่ → สร้างโปรไฟล์
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(split_part(new.email, '@', 1)), ''),
      'สมาชิก'
    ), 80)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ทีมที่ยังอยู่ต้องมีผู้ดูแลอย่างน้อย 1 คน (ลบทั้งทีมได้ตามปกติ)
create function private.ensure_team_has_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- ล็อกแถวทีม กันผู้ดูแลสองคนถอดสิทธิ์กันพร้อมกัน
  perform 1 from public.teams where id = old.team_id for update;
  if found and not exists (
    select 1 from public.team_members where team_id = old.team_id and is_admin
  ) then
    raise exception 'ทีมต้องมีผู้ดูแลอย่างน้อย 1 คน โอนสิทธิ์ก่อน'
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create trigger team_members_keep_admin
  after update or delete on public.team_members
  for each row when (old.is_admin)
  execute function private.ensure_team_has_admin();

-- เอาสมาชิกออก → ลบคำเชิญที่ค้างของคนนั้น ไม่ให้กดกลับเข้าทีมเองได้
create function private.drop_invitations_of_removed_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.team_invitations i
  using auth.users u
  where u.id = old.user_id and i.team_id = old.team_id and i.email = lower(u.email);
  return null;
end;
$$;

create trigger team_members_drop_invitations
  after delete on public.team_members
  for each row execute function private.drop_invitations_of_removed_member();

-- ---------------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------------
-- สร้างทีม: คนสร้างเป็นผู้ดูแลคนแรก (ทำในครั้งเดียว ไม่เปิดให้ insert ตรง)
create function public.create_team(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_team_id uuid;
begin
  if auth.uid() is null then
    raise exception 'ต้องเข้าสู่ระบบก่อน' using errcode = 'insufficient_privilege';
  end if;
  insert into public.teams (name, created_by)
  values (btrim(p_name), auth.uid())
  returning id into v_team_id;
  insert into public.team_members (team_id, user_id, is_admin)
  values (v_team_id, auth.uid(), true);
  return v_team_id;
end;
$$;

-- คำเชิญที่ส่งถึงอีเมลของฉัน (ยังไม่เป็นสมาชิก จึงอ่านชื่อทีมตรง ๆ ไม่ได้)
create function public.my_invitations()
returns table (id uuid, team_id uuid, team_name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.team_id, t.name, i.created_at
  from public.team_invitations i
  join public.teams t on t.id = i.team_id
  join auth.users u on lower(u.email) = i.email
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
  order by i.created_at;
$$;

create function public.accept_invitation(p_invitation_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_team_id uuid;
begin
  delete from public.team_invitations i
  using auth.users u
  where i.id = p_invitation_id
    and u.id = auth.uid()
    and u.email_confirmed_at is not null
    and lower(u.email) = i.email
  returning i.team_id into v_team_id;

  if v_team_id is null then
    raise exception 'ไม่พบคำเชิญ' using errcode = 'insufficient_privilege';
  end if;

  insert into public.team_members (team_id, user_id)
  values (v_team_id, auth.uid())
  on conflict (team_id, user_id) do nothing;
  return v_team_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- สิทธิ์ระดับตาราง/คอลัมน์ (ระบุเองทั้งหมด ไม่พึ่งค่าเริ่มต้นของโปรเจกต์)
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.teams, public.team_members,
  public.team_invitations, public.projects from anon, authenticated;

grant select, update (display_name) on public.profiles to authenticated;
grant select, update (name), delete on public.teams to authenticated;
grant select, update (is_admin), delete on public.team_members to authenticated;
grant select, insert (team_id, email, invited_by), delete on public.team_invitations to authenticated;
grant select, insert (team_id, name, require_review),
  update (name, require_review, archived) on public.projects to authenticated;

grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.is_team_member(uuid), private.is_team_admin(uuid),
  private.shares_team_with(uuid) to authenticated;

revoke execute on function public.create_team(text), public.my_invitations(),
  public.accept_invitation(uuid) from public, anon;
grant execute on function public.create_team(text), public.my_invitations(),
  public.accept_invitation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invitations enable row level security;
alter table public.projects enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_team_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy teams_select on public.teams for select to authenticated
  using (private.is_team_member(id));
create policy teams_update on public.teams for update to authenticated
  using (private.is_team_admin(id)) with check (private.is_team_admin(id));
create policy teams_delete on public.teams for delete to authenticated
  using (private.is_team_admin(id));

create policy team_members_select on public.team_members for select to authenticated
  using (private.is_team_member(team_id));
create policy team_members_update on public.team_members for update to authenticated
  using (private.is_team_admin(team_id)) with check (private.is_team_admin(team_id));
-- ผู้ดูแลลบใครก็ได้ ส่วนสมาชิกลบได้แค่ตัวเอง (ออกจากทีม)
create policy team_members_delete on public.team_members for delete to authenticated
  using (user_id = (select auth.uid()) or private.is_team_admin(team_id));

create policy team_invitations_select on public.team_invitations for select to authenticated
  using (private.is_team_admin(team_id));
create policy team_invitations_insert on public.team_invitations for insert to authenticated
  with check (private.is_team_admin(team_id) and invited_by = (select auth.uid()));
create policy team_invitations_delete on public.team_invitations for delete to authenticated
  using (private.is_team_admin(team_id));

create policy projects_select on public.projects for select to authenticated
  using (private.is_team_member(team_id));
create policy projects_insert on public.projects for insert to authenticated
  with check (private.is_team_member(team_id));
create policy projects_update on public.projects for update to authenticated
  using (private.is_team_member(team_id)) with check (private.is_team_member(team_id));
-- ไม่มี policy ลบโปรเจกต์: ใช้ archived แทน เพื่อไม่ให้งานและประวัติหาย
