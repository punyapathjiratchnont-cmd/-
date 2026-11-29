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
