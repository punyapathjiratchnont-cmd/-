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
