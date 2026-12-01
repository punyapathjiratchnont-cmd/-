-- รันไฟล์นี้ไฟล์เดียวใน SQL Editor (บัตรสมาชิก + สีบัตร + ดักข้อมูลมั่ว + ให้ทีมดูบัตรได้ + รหัสเข้าทีม 2481012 + เป้าหมายในชีวิต + ปฏิทินทีม + แผนรายเดือน + To-do list) รันซ้ำได้ไม่ error
-- บัตรสมาชิก: ข้อมูลส่วนตัวของผู้ใช้ (เห็นได้เฉพาะเจ้าของ ไม่ใช่เพื่อนร่วมทีม) และรูปใน Storage ส่วนตัว
-- เขียนให้รันซ้ำได้

create table if not exists public.profile_details (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  birth_date date not null check (birth_date between date '1900-01-01' and (now() at time zone 'Asia/Bangkok')::date),
  gender text not null check (gender in ('male', 'female', 'other', 'unspecified')),
  phone text not null check (phone ~ '^0[0-9]{8,9}$'),
  school text not null check (char_length(btrim(school)) between 1 and 120),
  photo_path text not null, -- บังคับมีรูป
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_details_own_photo check (photo_path = user_id::text || '/photo.jpg')
);

revoke all on public.profile_details from anon, authenticated;
grant select, insert (user_id, birth_date, gender, phone, school, photo_path, updated_at),
  update (user_id, birth_date, gender, phone, school, photo_path, updated_at), delete
  on public.profile_details to authenticated;
alter table public.profile_details enable row level security;
drop policy if exists profile_details_own on public.profile_details;
create policy profile_details_own on public.profile_details for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- รูปบัตร: bucket ส่วนตัว path "<user_id>/photo.jpg" เจ้าของเท่านั้น (มีเฉพาะบน Supabase จริง)
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('id-photos', 'id-photos', false, 2097152, array['image/jpeg'])
    on conflict (id) do nothing;
    execute 'drop policy if exists id_photos_own on storage.objects';
    execute $p$create policy id_photos_own on storage.objects for all to authenticated
      using (bucket_id = 'id-photos' and split_part(name, '/', 1) = (select auth.uid())::text)
      with check (bucket_id = 'id-photos' and name = (select auth.uid())::text || '/photo.jpg')$p$;
  end if;
end $$;

-- สีบัตรสมาชิกที่ผู้ใช้เลือกตอนออกบัตร (รันซ้ำได้)
alter table public.profile_details
  add column if not exists card_color text not null default 'green'
    constraint profile_details_card_color check (card_color in ('purple', 'red', 'green', 'sky', 'yellow', 'navy', 'orange'));
grant insert (card_color), update (card_color) on public.profile_details to authenticated;

-- ดักข้อมูลมั่วในบัตรที่ฐานข้อมูลอีกชั้น (หน้าเว็บตรวจละเอียดกว่า) รันซ้ำได้
alter table public.profile_details drop constraint if exists profile_details_phone_check;
alter table public.profile_details drop constraint if exists profile_details_real_phone;
alter table public.profile_details add constraint profile_details_real_phone check (
  (phone ~ '^0[689][0-9]{8}$' or phone ~ '^0[2-7][0-9]{7}$')
  and phone !~ '([0-9])\1{5,}'
);
alter table public.profile_details drop constraint if exists profile_details_school_check;
alter table public.profile_details drop constraint if exists profile_details_real_school;
alter table public.profile_details add constraint profile_details_real_school check (
  char_length(btrim(school)) between 3 and 120 and school ~ '[A-Za-zก-๏].*[A-Za-zก-๏].*[A-Za-zก-๏]'
);

-- อีเมลบนบัตร: ฐานข้อมูลเติมเองจากบัญชีที่ล็อกอิน ผู้ใช้ส่งค่าเองไม่ได้
alter table public.profile_details add column if not exists email text;

create or replace function private.fill_card_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.email := (select u.email from auth.users u where u.id = new.user_id);
  return new;
end;
$$;
drop trigger if exists profile_details_email on public.profile_details;
create trigger profile_details_email before insert or update on public.profile_details
  for each row execute function private.fill_card_email();
update public.profile_details set updated_at = updated_at; -- เติมแถวเดิม

drop policy if exists profile_details_team_read on public.profile_details;
create policy profile_details_team_read on public.profile_details for select to authenticated
  using (private.shares_team_with(user_id));

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'drop policy if exists id_photos_team_read on storage.objects';
    execute $p$create policy id_photos_team_read on storage.objects for select to authenticated
      using (case when bucket_id = 'id-photos'
             then private.shares_team_with(split_part(name, '/', 1)::uuid) else false end)$p$;
  end if;
end $$;

-- เป้าหมายในชีวิต + ฟังก์ชันเข้าทีมเดียวด้วยรหัส 2481012 (รันซ้ำได้)
alter table public.profile_details add column if not exists life_goal text;
grant insert (life_goal), update (life_goal) on public.profile_details to authenticated;

create or replace function public.join_main_team(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_team_id uuid;
  v_created boolean := false;
begin
  if v_uid is null then
    raise exception 'กรุณาเข้าสู่ระบบก่อน';
  end if;
  if btrim(coalesce(p_code, '')) <> '2481012' then
    raise exception 'รหัสเข้าทีมไม่ถูกต้อง';
  end if;

  select id into v_team_id from public.teams order by created_at asc limit 1;
  if v_team_id is null then
    insert into public.teams (name, created_by)
    values ('ทีมของเรา', v_uid)
    returning id into v_team_id;
    v_created := true;
  end if;

  insert into public.team_members (team_id, user_id, is_admin)
  values (v_team_id, v_uid, v_created)
  on conflict (team_id, user_id) do nothing;

  return v_team_id;
end;
$$;

revoke all on function public.join_main_team(text) from public, anon;
grant execute on function public.join_main_team(text) to authenticated;

-- ปฏิทินทีม: เป้าหมายของทีมและเช็คพอยต์ ทุกคนในทีมเพิ่ม แก้ ลบได้ (รันซ้ำได้)
create table if not exists public.team_goals (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  color text not null default 'blue' check (color in ('blue', 'green', 'orange', 'red', 'purple', 'sky')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists team_goals_team_id_idx on public.team_goals (team_id);

create table if not exists public.checkpoints (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.team_goals (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  due_date date not null,
  done_at timestamptz, -- null = ยังไม่ถึง
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists checkpoints_goal_id_idx on public.checkpoints (goal_id, due_date);

revoke all on public.team_goals, public.checkpoints from anon, authenticated;
grant select, delete, insert (team_id, name, color), update (name, color) on public.team_goals to authenticated;
grant select, delete, insert (goal_id, title, due_date), update (title, due_date, done_at) on public.checkpoints to authenticated;

alter table public.team_goals enable row level security;
alter table public.checkpoints enable row level security;

drop policy if exists team_goals_member on public.team_goals;
create policy team_goals_member on public.team_goals for all to authenticated
  using (private.is_team_member(team_id)) with check (private.is_team_member(team_id));

-- เห็นเป้าหมายได้ (ผ่าน RLS ด้านบน) = จัดการเช็คพอยต์ของเป้าหมายนั้นได้
drop policy if exists checkpoints_member on public.checkpoints;
create policy checkpoints_member on public.checkpoints for all to authenticated
  using (exists (select 1 from public.team_goals g where g.id = goal_id))
  with check (exists (select 1 from public.team_goals g where g.id = goal_id));

-- แผนใหญ่รายเดือน: หัวข้อสั้น ๆ ของแต่ละเดือน ทุกคนในทีมเพิ่ม แก้ ลบได้ (รันซ้ำได้)
create table if not exists public.month_topics (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  month date not null check (extract(day from month) = 1), -- วันแรกของเดือน
  title text not null check (char_length(btrim(title)) between 1 and 200),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists month_topics_team_month_idx on public.month_topics (team_id, month);

revoke all on public.month_topics from anon, authenticated;
grant select, delete, insert (team_id, month, title), update (title) on public.month_topics to authenticated;

alter table public.month_topics enable row level security;
drop policy if exists month_topics_member on public.month_topics;
create policy month_topics_member on public.month_topics for all to authenticated
  using (private.is_team_member(team_id)) with check (private.is_team_member(team_id));

-- To-do list ของทีม: หัวข้องาน + งานย่อย + ผู้รับกี่คนก็ได้ + แท็กโปรเจกต์ (รันซ้ำได้)
-- งานที่ยังไม่มีผู้รับ = งานเปิดรับ ใครในทีมกดรับได้
create table if not exists public.team_todos (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  tag text check (char_length(btrim(tag)) between 1 and 40), -- ชื่อโปรเจกต์
  done_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists team_todos_team_id_idx on public.team_todos (team_id, created_at);

create table if not exists public.todo_items (
  id uuid primary key default gen_random_uuid(),
  todo_id uuid not null references public.team_todos (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  done_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists todo_items_todo_id_idx on public.todo_items (todo_id, created_at);

create table if not exists public.todo_assignees (
  todo_id uuid not null references public.team_todos (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (todo_id, user_id)
);

revoke all on public.team_todos, public.todo_items, public.todo_assignees from anon, authenticated;
grant select, delete, insert (team_id, title, tag), update (title, tag, done_at) on public.team_todos to authenticated;
grant select, delete, insert (todo_id, title), update (title, done_at) on public.todo_items to authenticated;
grant select, delete, insert (todo_id, user_id) on public.todo_assignees to authenticated;

alter table public.team_todos enable row level security;
alter table public.todo_items enable row level security;
alter table public.todo_assignees enable row level security;

drop policy if exists team_todos_member on public.team_todos;
create policy team_todos_member on public.team_todos for all to authenticated
  using (private.is_team_member(team_id)) with check (private.is_team_member(team_id));

drop policy if exists todo_items_member on public.todo_items;
create policy todo_items_member on public.todo_items for all to authenticated
  using (exists (select 1 from public.team_todos t where t.id = todo_id))
  with check (exists (select 1 from public.team_todos t where t.id = todo_id));

-- เห็นงานได้ = จัดการผู้รับได้ แต่ผู้รับต้องอยู่ในทีมของงานนั้น
drop policy if exists todo_assignees_member on public.todo_assignees;
create policy todo_assignees_member on public.todo_assignees for all to authenticated
  using (exists (select 1 from public.team_todos t where t.id = todo_id))
  with check (exists (
    select 1 from public.team_todos t
    join public.team_members m on m.team_id = t.team_id
    where t.id = todo_assignees.todo_id and m.user_id = todo_assignees.user_id
  ));

-- ออกจากทีมแล้วหลุดจากงานของทีมนั้น งานที่ไม่เหลือใครจะกลับเป็นงานเปิดรับ
create or replace function private.drop_todo_assignments() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.todo_assignees a using public.team_todos t
  where t.id = a.todo_id and t.team_id = old.team_id and a.user_id = old.user_id;
  return null;
end;
$$;
drop trigger if exists team_members_drop_todos on public.team_members;
create trigger team_members_drop_todos after delete on public.team_members
  for each row execute function private.drop_todo_assignments();

-- To-do: รายละเอียดงาน วันที่ กำหนดส่ง ความสำคัญ ป้ายกำกับ ความคิดเห็น ไฟล์แนบ
-- และสร้างงานพร้อมคนทำงาน + งานย่อยในครั้งเดียว (รันซ้ำได้)
alter table public.team_todos add column if not exists details text not null default ''
  constraint team_todos_details check (char_length(details) <= 2000);
alter table public.team_todos add column if not exists due_date date;
alter table public.team_todos add column if not exists deadline date;
alter table public.team_todos add column if not exists priority smallint not null default 4
  constraint team_todos_priority check (priority between 1 and 4);
alter table public.team_todos add column if not exists labels text[] not null default '{}'
  constraint team_todos_labels check (cardinality(labels) <= 10);
grant insert (id, details, due_date, deadline, priority, labels), update (details, due_date, deadline, priority, labels)
  on public.team_todos to authenticated;
-- งานย่อยที่เพิ่มพร้อมกันต้องเรียงตามลำดับที่พิมพ์
alter table public.todo_items alter column created_at set default clock_timestamp();

-- ความคิดเห็น: ทุกคนในทีมอ่านและเขียนได้ ลบได้เฉพาะของตัวเอง
create table if not exists public.todo_comments (
  id uuid primary key default gen_random_uuid(),
  todo_id uuid not null references public.team_todos (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists todo_comments_todo_id_idx on public.todo_comments (todo_id, created_at);
revoke all on public.todo_comments from anon, authenticated;
grant select, delete, insert (todo_id, body) on public.todo_comments to authenticated;
alter table public.todo_comments enable row level security;
drop policy if exists todo_comments_select on public.todo_comments;
create policy todo_comments_select on public.todo_comments for select to authenticated
  using (exists (select 1 from public.team_todos t where t.id = todo_id));
drop policy if exists todo_comments_insert on public.todo_comments;
create policy todo_comments_insert on public.todo_comments for insert to authenticated
  with check (exists (select 1 from public.team_todos t where t.id = todo_id));
drop policy if exists todo_comments_delete on public.todo_comments;
create policy todo_comments_delete on public.todo_comments for delete to authenticated
  using (created_by = (select auth.uid()) and exists (select 1 from public.team_todos t where t.id = todo_id));

-- ไฟล์แนบ: Storage ส่วนตัว path "<todo_id>/<ชื่อไฟล์>" สมาชิกทีมของงานเท่านั้น
create or replace function private.can_access_todo_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1 from public.team_todos t
    where t.id = split_part(p_name, '/', 1)::uuid and private.is_team_member(t.team_id)
  );
exception when invalid_text_representation then
  return false;
end;
$$;
revoke execute on function private.can_access_todo_file(text) from public;
grant execute on function private.can_access_todo_file(text) to authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('todo-files', 'todo-files', false, 10485760)
    on conflict (id) do nothing;
    execute 'drop policy if exists todo_files_all on storage.objects';
    execute $p$create policy todo_files_all on storage.objects for all to authenticated
      using (bucket_id = 'todo-files' and private.can_access_todo_file(name))
      with check (bucket_id = 'todo-files' and private.can_access_todo_file(name))$p$;
  end if;
end $$;

-- security invoker: RLS ของผู้เรียกยังบังคับครบ และถ้าส่วนไหนไม่ผ่านจะยกเลิกทั้งชุด
drop function if exists public.create_todo(uuid, text, text, text, uuid[], text[]);
create or replace function public.create_todo(
  p_id uuid, p_team_id uuid, p_title text, p_details text, p_tag text, p_due date, p_deadline date,
  p_priority smallint, p_labels text[], p_assignees uuid[], p_items text[]
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_item text;
begin
  insert into public.team_todos (id, team_id, title, details, tag, due_date, deadline, priority, labels)
  values (p_id, p_team_id, btrim(p_title), btrim(coalesce(p_details, '')), nullif(btrim(coalesce(p_tag, '')), ''),
          p_due, p_deadline, coalesce(p_priority, 4), coalesce(p_labels, '{}'));

  insert into public.todo_assignees (todo_id, user_id)
  select distinct p_id, u from unnest(p_assignees) as u;

  foreach v_item in array coalesce(p_items, '{}') loop
    if btrim(v_item) <> '' then
      insert into public.todo_items (todo_id, title) values (p_id, btrim(v_item));
    end if;
  end loop;
  return p_id;
end;
$$;
revoke execute on function public.create_todo(uuid, uuid, text, text, text, date, date, smallint, text[], uuid[], text[]) from public, anon;
grant execute on function public.create_todo(uuid, uuid, text, text, text, date, date, smallint, text[], uuid[], text[]) to authenticated;

-- To-do: จำว่างานไหนเป็นงานกลาง และใครเป็นคนใส่ผู้รับแต่ละคน (รันซ้ำได้)
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'team_todos' and column_name = 'central'
  ) then
    alter table public.team_todos add column central boolean not null default false;
    -- งานเดิมที่ยังไม่มีคนรับถือเป็นงานกลาง
    update public.team_todos t set central = true
    where not exists (select 1 from public.todo_assignees a where a.todo_id = t.id);
  end if;
end $$;
grant insert (central) on public.team_todos to authenticated;

-- เติมอัตโนมัติจากคนที่ล็อกอิน ผู้ใช้ส่งค่าเองไม่ได้ (ไม่มีสิทธิ์ insert คอลัมน์นี้)
alter table public.todo_assignees add column if not exists added_by uuid references public.profiles (id) on delete set null;
alter table public.todo_assignees alter column added_by set default auth.uid();

create or replace function public.create_todo(
  p_id uuid, p_team_id uuid, p_title text, p_details text, p_tag text, p_due date, p_deadline date,
  p_priority smallint, p_labels text[], p_assignees uuid[], p_items text[]
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_item text;
begin
  insert into public.team_todos (id, team_id, title, details, tag, due_date, deadline, priority, labels, central)
  values (p_id, p_team_id, btrim(p_title), btrim(coalesce(p_details, '')), nullif(btrim(coalesce(p_tag, '')), ''),
          p_due, p_deadline, coalesce(p_priority, 4), coalesce(p_labels, '{}'), coalesce(cardinality(p_assignees), 0) = 0);

  insert into public.todo_assignees (todo_id, user_id)
  select distinct p_id, u from unnest(p_assignees) as u;

  foreach v_item in array coalesce(p_items, '{}') loop
    if btrim(v_item) <> '' then
      insert into public.todo_items (todo_id, title) values (p_id, btrim(v_item));
    end if;
  end loop;
  return p_id;
end;
$$;

-- เป้าหมาย (ซ้อนได้ 4 ชั้น) → โปรเจกต์ (มีหลักไมล์ + อัปเดต) → งาน (team_todos) → งานย่อย (รันซ้ำได้)

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  parent_id uuid references public.goals (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  owner_id uuid references public.profiles (id) on delete set null,
  target_date date,
  status text not null default 'planning' check (status in ('planning', 'doing', 'done', 'cancelled')),
  health_override text check (health_override in ('normal', 'risk', 'late')), -- null = คำนวณเอง
  archived boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists goals_team_id_idx on public.goals (team_id);
create index if not exists goals_parent_id_idx on public.goals (parent_id);

alter table public.projects add column if not exists goal_id uuid references public.goals (id) on delete set null;
alter table public.projects add column if not exists description text not null default ''
  constraint projects_description check (char_length(description) <= 2000);
alter table public.projects add column if not exists owner_id uuid references public.profiles (id) on delete set null;
alter table public.projects add column if not exists target_date date;
alter table public.projects add column if not exists status text not null default 'planning'
  constraint projects_status check (status in ('planning', 'doing', 'done', 'cancelled'));
alter table public.projects add column if not exists health_override text
  constraint projects_health check (health_override in ('normal', 'risk', 'late'));
alter table public.projects add column if not exists update_every_days smallint not null default 7
  constraint projects_update_every check (update_every_days between 1 and 90);

alter table public.team_todos add column if not exists project_id uuid references public.projects (id) on delete set null;
alter table public.team_todos add column if not exists is_blocked boolean not null default false;
create index if not exists team_todos_project_id_idx on public.team_todos (project_id);

create table if not exists public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  due_date date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists project_milestones_project_idx on public.project_milestones (project_id);

create table if not exists public.project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists project_updates_project_idx on public.project_updates (project_id, created_at);

create table if not exists public.project_update_comments (
  id uuid primary key default gen_random_uuid(),
  update_id uuid not null references public.project_updates (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists project_update_comments_idx on public.project_update_comments (update_id, created_at);

-- ประวัติ: ใคร ทำอะไร เมื่อไร (เขียนได้จาก trigger เท่านั้น)
create table if not exists public.plan_events (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  entity text not null,
  entity_id uuid not null,
  project_id uuid,
  action text not null check (action in ('created', 'updated', 'deleted')),
  changes jsonb not null default '{}',
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists plan_events_project_idx on public.plan_events (project_id, created_at);
create index if not exists plan_events_entity_idx on public.plan_events (entity_id, created_at);

-- ---------------------------------------------------------------------------
-- กันวนลูป จำกัด 4 ชั้น และห้ามโยงข้ามทีม
-- ---------------------------------------------------------------------------
create or replace function private.check_goal_parent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_cursor uuid := new.parent_id;
  v_team uuid;
  v_above int := 0;
  v_height int;
begin
  if new.parent_id is null then return new; end if;
  -- กันสองคนย้ายสวนกันพร้อมกันจนเกิดวงวน
  perform pg_advisory_xact_lock(hashtext(new.team_id::text));
  select team_id into v_team from public.goals where id = new.parent_id;
  if v_team is distinct from new.team_id then
    raise exception 'เป้าหมายแม่ต้องอยู่ทีมเดียวกัน' using errcode = 'check_violation';
  end if;
  while v_cursor is not null loop
    if v_cursor = new.id then
      raise exception 'ย้ายไม่ได้ จะทำให้เป้าหมายวนลูป' using errcode = 'check_violation';
    end if;
    v_above := v_above + 1;
    exit when v_above > 4;
    select parent_id into v_cursor from public.goals where id = v_cursor;
  end loop;
  with recursive below (id, level) as (
    select new.id, 1
    union all
    select g.id, b.level + 1 from public.goals g join below b on g.parent_id = b.id where b.level < 5
  )
  select max(level) into v_height from below;
  if v_above + v_height > 4 then
    raise exception 'ซ้อนเป้าหมายได้ไม่เกิน 4 ชั้น' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists goals_check_parent on public.goals;
create trigger goals_check_parent before insert or update of parent_id on public.goals
  for each row execute function private.check_goal_parent();

create or replace function private.check_project_goal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.goal_id is not null and not exists (select 1 from public.goals g where g.id = new.goal_id and g.team_id = new.team_id) then
    raise exception 'เป้าหมายต้องอยู่ทีมเดียวกับโปรเจกต์' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists projects_check_goal on public.projects;
create trigger projects_check_goal before insert or update of goal_id on public.projects
  for each row execute function private.check_project_goal();

create or replace function private.check_todo_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.project_id is not null and not exists (select 1 from public.projects p where p.id = new.project_id and p.team_id = new.team_id) then
    raise exception 'โปรเจกต์ต้องอยู่ทีมเดียวกับงาน' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists team_todos_check_project on public.team_todos;
create trigger team_todos_check_project before insert or update of project_id on public.team_todos
  for each row execute function private.check_todo_project();

-- ---------------------------------------------------------------------------
-- บันทึกประวัติ
-- ---------------------------------------------------------------------------
create or replace function private.log_plan_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_changes jsonb := '{}';
  v_team uuid;
  v_project uuid;
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(n.key, n.value), '{}') into v_changes
    from jsonb_each(to_jsonb(new)) n
    where to_jsonb(old) -> n.key is distinct from n.value;
    if v_changes = '{}' then return null; end if;
  else
    v_changes := jsonb_build_object('name', coalesce(v_row ->> 'name', v_row ->> 'title', v_row ->> 'body'));
  end if;

  if tg_table_name = 'projects' then
    v_project := (v_row ->> 'id')::uuid;
  else
    v_project := (v_row ->> 'project_id')::uuid;
  end if;
  v_team := (v_row ->> 'team_id')::uuid;
  if v_team is null then
    select team_id into v_team from public.projects where id = v_project;
  end if;
  -- ทีมกำลังถูกลบ: ไม่ต้องบันทึก
  if v_team is null or not exists (select 1 from public.teams where id = v_team) then return null; end if;

  insert into public.plan_events (team_id, entity, entity_id, project_id, action, changes, actor_id)
  values (v_team, tg_table_name, (v_row ->> 'id')::uuid, v_project,
          case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end,
          v_changes, auth.uid());
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['goals', 'projects', 'team_todos', 'project_milestones', 'project_updates'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_history', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.log_plan_change()', t || '_history', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- สิทธิ์: ทีมแบนราบ สมาชิกทุกคนสร้างและแก้ได้ (เป้าหมาย/โปรเจกต์ไม่มีสิทธิ์ลบ ใช้เก็บถาวร)
-- ---------------------------------------------------------------------------
revoke all on public.goals, public.project_milestones, public.project_updates, public.project_update_comments, public.plan_events
  from anon, authenticated;
grant select,
  insert (id, team_id, parent_id, name, description, owner_id, target_date, status, health_override),
  update (parent_id, name, description, owner_id, target_date, status, health_override, archived)
  on public.goals to authenticated;
grant insert (id, goal_id, description, owner_id, target_date, status, health_override, update_every_days),
  update (goal_id, description, owner_id, target_date, status, health_override, update_every_days)
  on public.projects to authenticated;
grant insert (project_id, is_blocked), update (project_id, is_blocked) on public.team_todos to authenticated;
grant select, delete, insert (id, project_id, name, due_date), update (name, due_date, done_at) on public.project_milestones to authenticated;
grant select, insert (id, project_id, body) on public.project_updates to authenticated;
grant select, insert (id, update_id, body) on public.project_update_comments to authenticated;
grant select on public.plan_events to authenticated;

alter table public.goals enable row level security;
alter table public.project_milestones enable row level security;
alter table public.project_updates enable row level security;
alter table public.project_update_comments enable row level security;
alter table public.plan_events enable row level security;

drop policy if exists goals_member on public.goals;
create policy goals_member on public.goals for all to authenticated
  using (private.is_team_member(team_id)) with check (private.is_team_member(team_id));

drop policy if exists project_milestones_member on public.project_milestones;
create policy project_milestones_member on public.project_milestones for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id))
  with check (exists (select 1 from public.projects p where p.id = project_id));

drop policy if exists project_updates_member on public.project_updates;
create policy project_updates_member on public.project_updates for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id))
  with check (exists (select 1 from public.projects p where p.id = project_id));

drop policy if exists project_update_comments_member on public.project_update_comments;
create policy project_update_comments_member on public.project_update_comments for all to authenticated
  using (exists (select 1 from public.project_updates u where u.id = update_id))
  with check (exists (select 1 from public.project_updates u where u.id = update_id));

drop policy if exists plan_events_member on public.plan_events;
create policy plan_events_member on public.plan_events for select to authenticated
  using (private.is_team_member(team_id));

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

-- งานร่วม: โน้ตร่วม (ทำพร้อมกัน) + คนที่ไม่ใช่ผู้ประสานงานแก้ได้เฉพาะส่วนตัวเอง
-- + เปลี่ยนผู้ประสานงานได้เมื่อคนเดิมยินยอม (รันซ้ำได้)

alter table public.tasks add column if not exists shared_note text not null default ''
  constraint tasks_shared_note check (char_length(shared_note) <= 5000);

-- ผู้ประสานงานยังอยู่ในทีม และผู้เรียกไม่ใช่เขา = ต้องขออนุญาต (ระบบเบื้องหลังไม่มี auth.uid() จึงผ่าน)
create or replace function private.not_coordinator(p_task public.tasks) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_task.task_type <> 'single'
    and auth.uid() is not null
    and p_task.coordinator_id is not null
    and p_task.coordinator_id <> auth.uid()
    and private.is_project_member(p_task.project_id, p_task.coordinator_id);
$$;

-- แก้เนื้อหา ลบ/กู้คืน หรือเปลี่ยนผู้รับ (= ผู้ประสานงาน) ของงานร่วม ได้เฉพาะผู้ประสานงาน
create or replace function private.guard_shared_task() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.not_coordinator(old) then return new; end if;
  if new.owner_id is distinct from old.owner_id then
    raise exception 'เปลี่ยนผู้ประสานงานได้เมื่อผู้ประสานงานคนเดิมยินยอม กด "ขอเป็นผู้ประสานงาน" แทน'
      using errcode = 'insufficient_privilege';
  end if;
  if (new.title, new.description, new.due_date, new.due_time, new.deadline, new.priority, new.labels, new.repeat, new.deleted_at, new.reviewer_id)
     is distinct from
     (old.title, old.description, old.due_date, old.due_time, old.deadline, old.priority, old.labels, old.repeat, old.deleted_at, old.reviewer_id) then
    raise exception 'งานร่วมนี้แก้ได้เฉพาะผู้ประสานงาน คุณแก้ได้เฉพาะส่วนของตัวเอง' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_guard_shared on public.tasks;
create trigger tasks_guard_shared before update on public.tasks
  for each row execute function private.guard_shared_task();

-- เพิ่ม/เอาคนออก: ผู้ประสานงานจัดการได้ทุกคน คนอื่นจัดการได้เฉพาะตัวเอง (เข้าช่วย/ถอนตัว)
create or replace function private.guard_participants() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks;
  v_user uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
begin
  select * into v_task from public.tasks where id = case when tg_op = 'DELETE' then old.task_id else new.task_id end;
  if v_task.id is not null and private.not_coordinator(v_task) and v_user <> auth.uid() then
    raise exception 'เพิ่มหรือเอาคนอื่นออกจากงานร่วมได้เฉพาะผู้ประสานงาน' using errcode = 'insufficient_privilege';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
drop trigger if exists task_participants_guard on public.task_participants;
create trigger task_participants_guard before insert or update of role or delete on public.task_participants
  for each row execute function private.guard_participants();

-- แบ่งงานย่อย: ผู้ประสานงานเป็นคนแตกงานย่อยและมอบให้แต่ละคน
create or replace function private.guard_split_child() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_parent public.tasks;
begin
  if new.parent_id is null then return new; end if;
  select * into v_parent from public.tasks where id = new.parent_id;
  if private.not_coordinator(v_parent) then
    raise exception 'ผู้ประสานงานเป็นคนแตกงานย่อย' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_guard_split_child on public.tasks;
create trigger tasks_guard_split_child before insert on public.tasks
  for each row execute function private.guard_split_child();

-- โน้ตร่วม: ผู้ประสานงานและผู้ร่วมงานแก้ได้ ลงประวัติทุกครั้ง
create or replace function public.set_shared_note(p_task_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if v_task.coordinator_id is distinct from auth.uid() and not exists (
    select 1 from public.task_participants where task_id = p_task_id and user_id = auth.uid()
  ) then
    raise exception 'แก้โน้ตร่วมได้เฉพาะผู้ร่วมงาน' using errcode = 'insufficient_privilege';
  end if;
  update public.tasks set shared_note = left(coalesce(p_note, ''), 5000) where id = p_task_id;
  insert into public.task_events (task_id, actor_id, type) values (p_task_id, auth.uid(), 'note');
end;
$$;

-- ขอเป็นผู้ประสานงาน: แจ้งคนเดิม คนเดิมกดส่งต่อ (มอบงาน) เมื่อยินยอม
create or replace function public.request_coordinator(p_task_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if v_task.task_type = 'single' or v_task.coordinator_id is null or v_task.coordinator_id = auth.uid() then
    raise exception 'ขอเป็นผู้ประสานงานได้เฉพาะงานร่วมที่คนอื่นประสานอยู่' using errcode = 'check_violation';
  end if;
  insert into public.task_events (task_id, actor_id, type) values (p_task_id, auth.uid(), 'coordinator_request');
  perform private.notify(v_task.coordinator_id, 'coordinator_request', p_task_id,
    private.person(auth.uid()) || ' ขอเป็นผู้ประสานงาน "' || left(v_task.title, 80) || '" ถ้ายินยอม มอบงานให้เขาได้เลย');
end;
$$;

revoke execute on function public.set_shared_note(uuid, text), public.request_coordinator(uuid) from public, anon;
grant execute on function public.set_shared_note(uuid, text), public.request_coordinator(uuid) to authenticated;
revoke execute on function private.not_coordinator(public.tasks) from public;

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

-- คอมเมนต์ในโปรเจกต์/เป้าหมาย พร้อม @พูดถึง และผู้ติดตาม (รันซ้ำได้)

create table if not exists public.plan_comments (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  entity text not null check (entity in ('project', 'goal')),
  entity_id uuid not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  mentions uuid[] not null default '{}',
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists plan_comments_entity_idx on public.plan_comments (entity_id, created_at);

create table if not exists public.plan_watchers (
  entity text not null check (entity in ('project', 'goal')),
  entity_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (entity_id, user_id)
);

revoke all on public.plan_comments, public.plan_watchers from anon, authenticated;
grant select, insert (team_id, entity, entity_id, body, mentions) on public.plan_comments to authenticated;
grant select on public.plan_watchers to authenticated;

alter table public.plan_comments enable row level security;
alter table public.plan_watchers enable row level security;
drop policy if exists plan_comments_member on public.plan_comments;
create policy plan_comments_member on public.plan_comments for all to authenticated
  using (private.is_team_member(team_id)) with check (private.is_team_member(team_id));
drop policy if exists plan_watchers_own on public.plan_watchers;
create policy plan_watchers_own on public.plan_watchers for select to authenticated
  using (user_id = (select auth.uid()));

-- ทีมของโปรเจกต์/เป้าหมาย (null = ไม่พบ)
create or replace function private.plan_entity_team(p_entity text, p_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case p_entity
    when 'project' then (select team_id from public.projects where id = p_id)
    when 'goal' then (select team_id from public.goals where id = p_id)
  end;
$$;

-- ตรวจว่าโปรเจกต์/เป้าหมายอยู่ในทีมเดียวกัน แล้วแจ้ง @พูดถึง และผู้ติดตาม
create or replace function private.on_plan_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_name text;
  v_url text;
begin
  if private.plan_entity_team(new.entity, new.entity_id) is distinct from new.team_id then
    raise exception 'ไม่พบโปรเจกต์หรือเป้าหมายนี้' using errcode = 'check_violation';
  end if;
  v_name := case new.entity
    when 'project' then (select '"' || left(name, 80) || '"' from public.projects where id = new.entity_id)
    else (select '"' || left(name, 80) || '"' from public.goals where id = new.entity_id)
  end;
  v_url := case new.entity when 'project' then '/goals/' || new.entity_id else '/todo?tab=goals' end;

  insert into public.plan_watchers (entity, entity_id, user_id) values (new.entity, new.entity_id, new.created_by) on conflict do nothing;
  foreach v_user in array new.mentions loop
    if v_user <> new.created_by and exists (select 1 from public.team_members where team_id = new.team_id and user_id = v_user) then
      insert into public.plan_watchers (entity, entity_id, user_id) values (new.entity, new.entity_id, v_user) on conflict do nothing;
      perform private.notify(v_user, 'mention', null,
        private.person(new.created_by) || ' พูดถึงคุณใน ' || v_name || ': ' || left(new.body, 120), v_url);
    end if;
  end loop;
  for v_user in
    select w.user_id from public.plan_watchers w
    where w.entity_id = new.entity_id and w.user_id <> new.created_by and not (w.user_id = any (new.mentions))
  loop
    perform private.notify(v_user, 'watch', null, private.person(new.created_by) || ' คอมเมนต์ใน ' || v_name, v_url);
  end loop;
  return new;
end;
$$;
drop trigger if exists plan_comments_notify on public.plan_comments;
create trigger plan_comments_notify before insert on public.plan_comments
  for each row execute function private.on_plan_comment();

-- ติดตาม / เลิกติดตามเอง
create or replace function public.set_plan_watch(p_entity text, p_id uuid, p_watch boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid := private.plan_entity_team(p_entity, p_id);
begin
  if v_team is null or not private.is_team_member(v_team) then
    raise exception 'ไม่พบโปรเจกต์หรือเป้าหมายนี้' using errcode = 'insufficient_privilege';
  end if;
  if p_watch then
    insert into public.plan_watchers (entity, entity_id, user_id) values (p_entity, p_id, auth.uid()) on conflict do nothing;
  else
    delete from public.plan_watchers where entity_id = p_id and user_id = auth.uid();
  end if;
end;
$$;
revoke execute on function public.set_plan_watch(text, uuid, boolean) from public, anon;
grant execute on function public.set_plan_watch(text, uuid, boolean) to authenticated;
revoke execute on function private.plan_entity_team(text, uuid) from public;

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

-- มุมมองที่บันทึกไว้ (ตัวกรองค้นหา): ส่วนตัวหรือแชร์ทั้งทีม (รันซ้ำได้)
create table if not exists public.saved_views (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  filters jsonb not null default '{}' check (jsonb_typeof(filters) = 'object' and pg_column_size(filters) <= 2000),
  shared boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists saved_views_team_idx on public.saved_views (team_id, created_at);

revoke all on public.saved_views from anon, authenticated;
grant select, delete, insert (team_id, name, filters, shared), update (name, filters, shared) on public.saved_views to authenticated;
alter table public.saved_views enable row level security;

-- เห็น: ของตัวเอง หรือที่แชร์ในทีมที่อยู่ / เขียน แก้ ลบ: เฉพาะของตัวเอง
drop policy if exists saved_views_select on public.saved_views;
create policy saved_views_select on public.saved_views for select to authenticated
  using (private.is_team_member(team_id) and (shared or created_by = (select auth.uid())));
drop policy if exists saved_views_write on public.saved_views;
create policy saved_views_write on public.saved_views for insert to authenticated
  with check (private.is_team_member(team_id) and created_by = (select auth.uid()));
drop policy if exists saved_views_update on public.saved_views;
create policy saved_views_update on public.saved_views for update to authenticated
  using (created_by = (select auth.uid())) with check (private.is_team_member(team_id) and created_by = (select auth.uid()));
drop policy if exists saved_views_delete on public.saved_views;
create policy saved_views_delete on public.saved_views for delete to authenticated
  using (created_by = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- อัปเดตโปรเจกต์/เป้าหมาย + สุขภาพ + หมุดหมาย + ความสัมพันธ์บล็อกงาน (รันซ้ำได้)
-- ---------------------------------------------------------------------------
alter table public.project_updates add column if not exists health text
  constraint project_updates_health check (health in ('on_track', 'at_risk', 'off_track'));
alter table public.project_updates add column if not exists target_type text not null default 'project'
  constraint project_updates_target_type check (target_type in ('project', 'goal'));
alter table public.project_updates add column if not exists target_id uuid;
update public.project_updates set target_id = project_id where target_id is null;

grant insert (health, target_type, target_id), update (body, health), delete on public.project_updates to authenticated;
drop policy if exists project_updates_edit_own on public.project_updates;
create policy project_updates_edit_own on public.project_updates for update to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));
drop policy if exists project_updates_delete_own on public.project_updates;
create policy project_updates_delete_own on public.project_updates for delete to authenticated
  using (created_by = (select auth.uid()));

alter table public.project_milestones add column if not exists sort_order int not null default 0;
grant insert (sort_order), update (sort_order) on public.project_milestones to authenticated;

alter table public.team_todos add column if not exists milestone_id uuid references public.project_milestones (id) on delete set null;
create index if not exists team_todos_milestone_idx on public.team_todos (milestone_id);
grant insert (milestone_id), update (milestone_id) on public.team_todos to authenticated;

create table if not exists public.todo_dependencies (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  blocker_id uuid not null references public.team_todos (id) on delete cascade,
  blocked_id uuid not null references public.team_todos (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint todo_dependencies_no_self check (blocker_id <> blocked_id),
  constraint todo_dependencies_unique unique (blocker_id, blocked_id)
);
create index if not exists todo_dependencies_team_idx on public.todo_dependencies (team_id);

revoke all on public.todo_dependencies from anon, authenticated;
grant select, insert (id, team_id, blocker_id, blocked_id), delete on public.todo_dependencies to authenticated;
alter table public.todo_dependencies enable row level security;

drop policy if exists todo_dependencies_member on public.todo_dependencies;
create policy todo_dependencies_member on public.todo_dependencies for all to authenticated
  using (private.is_team_member(team_id))
  with check (private.is_team_member(team_id));

-- ---------------------------------------------------------------------------
-- รวมระบบงาน: หน้า To-do ใช้ตาราง tasks + คัดลอกงาน To-do เดิม (รันซ้ำได้)
-- ---------------------------------------------------------------------------
-- รวมระบบงาน: หน้า To-do ใช้ตาราง tasks (สถานะ รับงาน ตรวจงาน งานร่วม กองกลาง ตามสเปค) (รันซ้ำได้)
-- งาน To-do เดิมถูกคัดลอกมาเป็นงานโดยใช้ id เดิม ตาราง team_todos เก็บไว้เป็นสำรอง ไม่ถูกลบ

-- ---------------------------------------------------------------------------
-- "งานโดดๆ" = งานในโปรเจกต์ซ่อนของทีม (inbox) ไม่แสดงเป็นโปรเจกต์ในหน้าจอ
-- ---------------------------------------------------------------------------
alter table public.projects add column if not exists is_inbox boolean not null default false;
create unique index if not exists projects_one_inbox on public.projects (team_id) where is_inbox;

create or replace function private.team_inbox(p_team_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  select id into v_id from public.projects where team_id = p_team_id and is_inbox;
  if v_id is null then
    insert into public.projects (team_id, name, is_inbox) values (p_team_id, 'ไม่มีโปรเจกต์', true)
    on conflict do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.projects where team_id = p_team_id and is_inbox;
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function private.team_inbox_on_create() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.team_inbox(new.id);
  return null;
end;
$$;
drop trigger if exists teams_create_inbox on public.teams;
create trigger teams_create_inbox after insert on public.teams
  for each row execute function private.team_inbox_on_create();

select private.team_inbox(id) from public.teams;

-- โปรเจกต์ inbox: ห้ามเก็บถาวร ห้ามเปลี่ยนเป็นโปรเจกต์ปกติ
create or replace function private.guard_inbox() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.is_inbox and (new.archived or not new.is_inbox) then
    raise exception 'แก้โปรเจกต์นี้ไม่ได้' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists projects_guard_inbox on public.projects;
create trigger projects_guard_inbox before update on public.projects
  for each row execute function private.guard_inbox();

-- เก็บถาวรโปรเจกต์ = งานข้างในไม่หาย กลายเป็นงานโดดๆ
create or replace function private.release_archived_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.archived and not old.archived then
    update public.tasks set project_id = private.team_inbox(new.team_id), milestone_id = null
    where project_id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists projects_release_tasks on public.projects;
create trigger projects_release_tasks after update of archived on public.projects
  for each row execute function private.release_archived_project();

-- ---------------------------------------------------------------------------
-- งาน: หมุดหมาย + ย้ายโปรเจกต์ได้ (ในทีมเดียวกันเท่านั้น)
-- ---------------------------------------------------------------------------
alter table public.tasks add column if not exists milestone_id uuid references public.project_milestones (id) on delete set null;
create index if not exists tasks_milestone_idx on public.tasks (milestone_id);
grant update (project_id, milestone_id) on public.tasks to authenticated;

create or replace function private.check_task_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.project_id is distinct from old.project_id then
    if (select team_id from public.projects where id = new.project_id)
       is distinct from (select team_id from public.projects where id = old.project_id) then
      raise exception 'ย้ายงานข้ามทีมไม่ได้' using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.projects where id = new.project_id and archived) then
      raise exception 'โปรเจกต์นี้เก็บถาวรแล้ว' using errcode = 'check_violation';
    end if;
    -- หมุดหมายของโปรเจกต์เดิมไม่ตามมา
    if new.milestone_id is not distinct from old.milestone_id then
      new.milestone_id := null;
    end if;
  end if;
  if new.milestone_id is not null
     and not exists (select 1 from public.project_milestones m where m.id = new.milestone_id and m.project_id = new.project_id) then
    raise exception 'หมุดหมายต้องอยู่ในโปรเจกต์เดียวกับงาน' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_check_project on public.tasks;
create trigger tasks_check_project before insert or update of project_id, milestone_id on public.tasks
  for each row execute function private.check_task_project();

-- ประวัติของโปรเจกต์ (หน้าโปรเจกต์) เห็นการสร้าง/แก้งานด้วย
drop trigger if exists tasks_history on public.tasks;
create trigger tasks_history after insert or update or delete on public.tasks
  for each row execute function private.log_plan_change();

-- ประวัติงาน: ย้ายโปรเจกต์ลงประวัติด้วย
create or replace function private.log_task_move() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.task_events (task_id, actor_id, type, from_value, to_value)
  values (new.id, auth.uid(), 'project', old.project_id::text, new.project_id::text);
  return null;
end;
$$;
drop trigger if exists tasks_log_move on public.tasks;
create trigger tasks_log_move after update of project_id on public.tasks
  for each row when (old.project_id is distinct from new.project_id)
  execute function private.log_task_move();

-- ---------------------------------------------------------------------------
-- ความสัมพันธ์บล็อกงาน และไฟล์แนบ ชี้ไปที่ tasks (id เดิม)
-- ---------------------------------------------------------------------------
create or replace function private.can_access_todo_file(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1 from public.tasks t join public.projects p on p.id = t.project_id
    where t.id = split_part(p_name, '/', 1)::uuid and private.is_team_member(p.team_id)
  ) or exists (
    select 1 from public.team_todos t
    where t.id = split_part(p_name, '/', 1)::uuid and private.is_team_member(t.team_id)
  );
exception when invalid_text_representation then
  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- คัดลอกงาน To-do เดิมมาเป็นงาน (ปิด trigger แจ้งเตือนระหว่างคัดลอก จะได้ไม่มีแจ้งเตือนย้อนหลังรัว)
-- ---------------------------------------------------------------------------
alter table public.comments disable trigger comments_notify;
alter table public.checklist_items disable trigger checklist_log_change;
alter table public.task_events disable trigger task_events_notify;
alter table public.tasks disable trigger tasks_history;

insert into public.tasks (
  id, project_id, milestone_id, title, description, status, owner_id, assigned_by, accepted_at,
  due_date, deadline, priority, labels, is_blocked, completed_at, created_by, created_at
)
select
  t.id,
  coalesce(
    (select p.id from public.projects p where p.id = t.project_id and not p.archived),
    (select p.id from public.projects p
     where p.team_id = t.team_id and not p.archived and not p.is_inbox
       and lower(btrim(p.name)) = lower(btrim(t.tag)) order by p.created_at limit 1),
    private.team_inbox(t.team_id)
  ),
  (select m.id from public.project_milestones m where m.id = t.milestone_id and m.project_id = t.project_id),
  left(btrim(t.title), 200),
  left(t.details, 5000),
  case when t.done_at is not null then 'done' when o.user_id is null then 'pool' else 'todo' end,
  case when t.done_at is null or o.user_id is not null then o.user_id end,
  case when o.added_by is distinct from o.user_id then o.added_by end,
  case when o.user_id is not null then coalesce(o.created_at, t.created_at) end,
  t.due_date,
  t.deadline,
  case when t.priority < 4 then 1 else 4 end,
  (select coalesce(array_agg(l), '{}') from (
     select l from unnest(t.labels) l
     union
     -- แท็กที่ไม่ตรงกับโปรเจกต์ไหน เก็บเป็นป้าย
     select t.tag where t.tag is not null and btrim(t.tag) <> '' and not exists (
       select 1 from public.projects p where p.team_id = t.team_id and lower(btrim(p.name)) = lower(btrim(t.tag)))
     limit 10) x),
  coalesce(t.is_blocked, false),
  t.done_at,
  t.created_by,
  t.created_at
from public.team_todos t
left join lateral (
  select a.user_id, a.added_by, a.created_at from public.todo_assignees a
  where a.todo_id = t.id order by a.created_at, a.user_id limit 1
) o on true
where btrim(t.title) <> ''
on conflict (id) do nothing;

-- คนทำคนอื่นๆ = ผู้ช่วย
insert into public.task_participants (task_id, user_id, role)
select a.todo_id, a.user_id, 'helper'
from public.todo_assignees a
join public.tasks k on k.id = a.todo_id
where a.user_id is distinct from k.owner_id
on conflict (task_id, user_id) do nothing;

insert into public.checklist_items (id, task_id, title, done, created_at)
select i.id, i.todo_id, left(btrim(i.title), 200), i.done_at is not null, i.created_at
from public.todo_items i join public.tasks k on k.id = i.todo_id
where btrim(i.title) <> ''
on conflict (id) do nothing;

insert into public.comments (id, task_id, author_id, body, created_at)
select c.id, c.todo_id, c.created_by, left(c.body, 2000), c.created_at
from public.todo_comments c join public.tasks k on k.id = c.todo_id
on conflict (id) do nothing;

alter table public.comments enable trigger comments_notify;
alter table public.checklist_items enable trigger checklist_log_change;
alter table public.task_events enable trigger task_events_notify;
alter table public.tasks enable trigger tasks_history;

-- ความสัมพันธ์บล็อกงานชี้ไปที่ tasks แทน
alter table public.todo_dependencies drop constraint if exists todo_dependencies_blocker_id_fkey;
alter table public.todo_dependencies drop constraint if exists todo_dependencies_blocked_id_fkey;
delete from public.todo_dependencies d
where not exists (select 1 from public.tasks where id = d.blocker_id)
   or not exists (select 1 from public.tasks where id = d.blocked_id);
alter table public.todo_dependencies add constraint todo_dependencies_blocker_id_fkey
  foreign key (blocker_id) references public.tasks (id) on delete cascade;
alter table public.todo_dependencies add constraint todo_dependencies_blocked_id_fkey
  foreign key (blocked_id) references public.tasks (id) on delete cascade;

-- ---------------------------------------------------------------------------
-- ออกจากทีม: งานถูกคืนกองกลางโดย release_tasks แล้ว แจ้งเพื่อนในทีมสั้นๆ
-- ---------------------------------------------------------------------------
create or replace function private.member_left_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_member uuid;
begin
  if not exists (select 1 from public.teams where id = old.team_id) then return null; end if;
  select display_name into v_name from public.profiles where id = old.user_id;
  for v_member in select user_id from public.team_members where team_id = old.team_id loop
    insert into public.notifications (user_id, type, actor_id, body, url)
    values (v_member, 'member_left', null,
            coalesce(v_name, 'สมาชิก') || ' ออกจากทีมแล้ว งานที่ค้างกลับไปกองกลาง', '/todo');
  end loop;
  return null;
end;
$$;

revoke execute on function private.team_inbox(uuid), private.team_inbox_on_create(), private.guard_inbox(),
  private.release_archived_project(), private.check_task_project(), private.log_task_move()
from public;

-- ---------------------------------------------------------------------------
-- Security Hardening (Pre-Release Audit Fixes — รันซ้ำได้)
-- ---------------------------------------------------------------------------
-- 1. กัน authenticated/anon เรียก take_push_batch / take_email_batch โดยตรง
revoke all on function public.take_push_batch(), public.take_email_batch() from public, anon, authenticated;
grant execute on function public.take_push_batch(), public.take_email_batch() to service_role;

-- 2. แยก RLS ของ project_updates ไม่ให้ FOR ALL ทับสิทธิ์แก้/ลบเฉพาะเจ้าของ
drop policy if exists project_updates_member on public.project_updates;
drop policy if exists project_updates_select on public.project_updates;
create policy project_updates_select on public.project_updates for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
drop policy if exists project_updates_insert on public.project_updates;
create policy project_updates_insert on public.project_updates for insert to authenticated
  with check (created_by = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id));
drop policy if exists project_updates_edit_own on public.project_updates;
create policy project_updates_edit_own on public.project_updates for update to authenticated
  using (created_by = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id))
  with check (created_by = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id));
drop policy if exists project_updates_delete_own on public.project_updates;
create policy project_updates_delete_own on public.project_updates for delete to authenticated
  using (created_by = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id));

-- 3. กันอดีตสมาชิกที่ออกจากทีมแล้วลบ saved_views ของทีม
drop policy if exists saved_views_delete on public.saved_views;
create policy saved_views_delete on public.saved_views for delete to authenticated
  using (private.is_team_member(team_id) and created_by = (select auth.uid()));

-- 4. กันเชื่อม todo_dependencies ข้ามทีม
create or replace function private.check_todo_dependency_team() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.tasks t join public.projects p on p.id = t.project_id
    where t.id = new.blocker_id and p.team_id = new.team_id
  ) or not exists (
    select 1 from public.tasks t join public.projects p on p.id = t.project_id
    where t.id = new.blocked_id and p.team_id = new.team_id
  ) then
    raise exception 'งานที่เชื่อมต้องอยู่ทีมเดียวกัน' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists todo_dependencies_check_team on public.todo_dependencies;
create trigger todo_dependencies_check_team before insert or update on public.todo_dependencies
  for each row execute function private.check_todo_dependency_team();
revoke execute on function private.check_todo_dependency_team() from public;

-- 5. ยึด Push Subscription เป็นของบัญชีปัจจุบันอย่างปลอดภัยเมื่อใช้เครื่องร่วมกัน
create or replace function public.upsert_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'ต้องเข้าสู่ระบบก่อน' using errcode = 'insufficient_privilege';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_uid, p_endpoint, p_p256dh, p_auth);
end;
$$;
revoke all on function public.upsert_push_subscription(text, text, text) from public, anon;
grant execute on function public.upsert_push_subscription(text, text, text) to authenticated;

notify pgrst, 'reload schema';
