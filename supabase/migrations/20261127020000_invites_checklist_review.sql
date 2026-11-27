-- ลิงก์เชิญ (แทนเชิญด้วยอีเมล), สีอวาตาร์, เช็กลิสต์ และตรวจงานโดยเพื่อน

-- ---------------------------------------------------------------------------
-- โปรไฟล์: ผู้ใช้ใหม่ตั้งชื่อที่แสดงและสีอวาตาร์
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column avatar_color text not null default 'brand'
    check (avatar_color in ('brand', 'done', 'pending', 'todo')),
  add column onboarded_at timestamptz;
grant update (avatar_color, onboarded_at) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- ลิงก์เชิญ: หมดอายุ ยกเลิกได้ จำกัดจำนวนครั้ง สมาชิกคนไหนก็สร้าง/ลบได้
-- ---------------------------------------------------------------------------
drop trigger team_members_drop_invitations on public.team_members;
drop function private.drop_invitations_of_removed_member();
drop function public.my_invitations();
drop function public.accept_invitation(uuid);
drop table public.team_invitations;

create table public.team_invite_links (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  max_uses int not null default 20,
  uses int not null default 0,
  created_at timestamptz not null default now()
);
create index team_invite_links_team_id_idx on public.team_invite_links (team_id);

revoke all on public.team_invite_links from anon, authenticated;
grant select, insert (team_id, created_by), delete on public.team_invite_links to authenticated;
alter table public.team_invite_links enable row level security;
create policy invite_links_select on public.team_invite_links for select to authenticated
  using (private.is_team_member(team_id));
create policy invite_links_insert on public.team_invite_links for insert to authenticated
  with check (private.is_team_member(team_id) and created_by = (select auth.uid()));
create policy invite_links_delete on public.team_invite_links for delete to authenticated
  using (private.is_team_member(team_id));

-- เอาคนออกจากทีม → ลิงก์เก่าทั้งหมดใช้ไม่ได้ กันกดกลับเข้ามาเอง
create function private.revoke_links_after_member_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.team_invite_links where team_id = old.team_id;
  return null;
end;
$$;
create trigger team_members_revoke_links
  after delete on public.team_members
  for each row execute function private.revoke_links_after_member_removed();

-- ชื่อทีมของลิงก์ที่ยังใช้ได้ (null = ใช้ไม่ได้แล้ว) — ต้องรู้ token เท่านั้น
create function public.preview_invite(p_token text) returns text
language sql stable security definer set search_path = '' as $$
  select t.name from public.team_invite_links l
  join public.teams t on t.id = l.team_id
  where l.token = p_token and l.expires_at > now() and l.uses < l.max_uses;
$$;

create function public.join_team(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_link public.team_invite_links;
begin
  if auth.uid() is null then
    raise exception 'ต้องเข้าสู่ระบบก่อน' using errcode = 'insufficient_privilege';
  end if;
  select * into v_link from public.team_invite_links where token = p_token for update;
  if not found or v_link.expires_at <= now() or v_link.uses >= v_link.max_uses then
    raise exception 'ลิงก์เชิญใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากเพื่อนในทีม' using errcode = 'insufficient_privilege';
  end if;
  insert into public.team_members (team_id, user_id)
  values (v_link.team_id, auth.uid())
  on conflict (team_id, user_id) do nothing;
  if found then
    update public.team_invite_links set uses = uses + 1 where id = v_link.id;
  end if;
  return v_link.team_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- เช็กลิสต์ในงาน
-- ---------------------------------------------------------------------------
create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  done boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index checklist_items_task_id_idx on public.checklist_items (task_id, created_at);

revoke all on public.checklist_items from anon, authenticated;
grant select, insert (task_id, title), update (title, done), delete on public.checklist_items to authenticated;
alter table public.checklist_items enable row level security;
create policy checklist_all on public.checklist_items for all to authenticated
  using (private.can_access_task(task_id)) with check (private.can_access_task(task_id));

create function private.log_checklist_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_item public.checklist_items := case when tg_op = 'DELETE' then old else new end;
  v_type text;
begin
  v_type := case
    when tg_op = 'INSERT' then 'item_added'
    when tg_op = 'DELETE' then 'item_removed'
    when old.done is distinct from new.done then case when new.done then 'item_done' else 'item_undone' end
    else 'item_renamed'
  end;
  -- ตอนลบทั้งงาน แถวงานหายไปแล้ว ไม่ต้องบันทึก
  if exists (select 1 from public.tasks where id = v_item.task_id) then
    insert into public.task_events (task_id, actor_id, type, note)
    values (v_item.task_id, auth.uid(), v_type, v_item.title);
  end if;
  return null;
end;
$$;
create trigger checklist_log_change
  after insert or update or delete on public.checklist_items
  for each row execute function private.log_checklist_change();

-- ---------------------------------------------------------------------------
-- ตรวจงานโดยเพื่อน
-- ---------------------------------------------------------------------------
-- เจ้าของใหม่เป็นคนตรวจเดิม หรือไม่มีเจ้าของ/ผู้ตรวจแล้ว → จัดให้สถานะยังถูกต้อง
create function private.keep_review_consistent() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.reviewer_id = new.owner_id then
    new.reviewer_id := null;
  end if;
  if new.status = 'review' and new.reviewer_id is null then
    new.status := 'doing';
  end if;
  return new;
end;
$$;
create trigger tasks_keep_review_consistent
  before update on public.tasks
  for each row execute function private.keep_review_consistent();

create or replace function private.release_tasks(p_user_id uuid, p_team_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.tasks t
  set status = 'pool', owner_id = null, assigned_by = null, accepted_at = null, proposed_due_date = null
  from public.projects p
  where p.id = t.project_id and t.owner_id = p_user_id and t.status <> 'done'
    and (p_team_id is null or p.team_id = p_team_id);

  update public.tasks t set reviewer_id = null
  from public.projects p
  where p.id = t.project_id and t.reviewer_id = p_user_id and t.status <> 'done'
    and (p_team_id is null or p.team_id = p_team_id);
$$;

create function public.set_reviewer(p_task_id uuid, p_reviewer_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if p_reviewer_id is not null then
    if p_reviewer_id = v_task.owner_id then
      raise exception 'ผู้ตรวจต้องไม่ใช่ผู้รับงานคนเดียวกัน' using errcode = 'check_violation';
    end if;
    if not private.is_project_member(v_task.project_id, p_reviewer_id) then
      raise exception 'ผู้ตรวจไม่ได้อยู่ในทีม' using errcode = 'check_violation';
    end if;
  end if;
  update public.tasks set reviewer_id = p_reviewer_id where id = p_task_id;
end;
$$;

-- จบงานหนึ่งครั้ง: งานทำซ้ำเลื่อนไปรอบถัดไปแทน
create function private.complete_task(p_task public.tasks) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_next date := p_task.due_date;
begin
  if p_task.repeat is not null and p_task.due_date is not null then
    loop
      v_next := case p_task.repeat
        when 'daily' then v_next + 1
        when 'weekdays' then v_next + case extract(isodow from v_next) when 5 then 3 when 6 then 2 else 1 end
        when 'weekly' then v_next + 7
        when 'monthly' then (v_next + interval '1 month')::date
        else (v_next + interval '1 year')::date
      end;
      exit when v_next > v_today;
    end loop;
    insert into public.task_events (task_id, actor_id, type, from_value, to_value)
    values (p_task.id, auth.uid(), 'repeated', p_task.due_date::text, v_next::text);
    update public.checklist_items set done = false where task_id = p_task.id and done;
    update public.tasks set status = 'todo', due_date = v_next, is_blocked = false where id = p_task.id;
  else
    update public.tasks set status = 'done', completed_at = now(), is_blocked = false where id = p_task.id;
  end if;
end;
$$;

create or replace function public.set_task_status(p_task_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
begin
  if p_status is null or p_status not in ('todo', 'doing', 'review', 'done') then
    raise exception 'สถานะไม่ถูกต้อง' using errcode = 'check_violation';
  end if;
  if v_task.status in ('pool', 'pending') then
    raise exception 'งานนี้ต้องมีคนรับก่อน' using errcode = 'check_violation';
  end if;
  if v_task.status = p_status then
    return;
  end if;
  if v_task.owner_id is null then
    raise exception 'งานนี้ไม่มีเจ้าของแล้ว สร้างงานใหม่แทน' using errcode = 'check_violation';
  end if;
  if p_status = 'review' and (v_task.reviewer_id is null or v_task.status = 'done') then
    raise exception 'เลือกผู้ตรวจก่อนส่งตรวจ' using errcode = 'check_violation';
  end if;
  if p_status = 'done' and v_task.reviewer_id is not null then
    raise exception 'งานนี้มีผู้ตรวจ กดส่งตรวจแทน' using errcode = 'check_violation';
  end if;

  if p_status = 'done' then
    perform private.complete_task(v_task);
  else
    update public.tasks set status = p_status, completed_at = null where id = p_task_id;
  end if;
end;
$$;

-- ผู้ตรวจเท่านั้น: อนุมัติ หรือ ขอแก้ (ต้องมีข้อความ)
create function public.review_task(p_task_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_task public.tasks := private.lock_task(p_task_id);
  v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if v_task.status <> 'review' or v_task.reviewer_id is distinct from auth.uid() then
    raise exception 'เฉพาะผู้ตรวจของงานที่รอตรวจเท่านั้น' using errcode = 'insufficient_privilege';
  end if;
  if p_approve then
    insert into public.task_events (task_id, actor_id, type) values (p_task_id, auth.uid(), 'approved');
    perform private.complete_task(v_task);
  else
    if v_note = '' then
      raise exception 'บอกสั้นๆ ว่าต้องแก้อะไร' using errcode = 'check_violation';
    end if;
    insert into public.task_events (task_id, actor_id, type, note)
    values (p_task_id, auth.uid(), 'changes_requested', v_note);
    insert into public.comments (task_id, author_id, body) values (p_task_id, auth.uid(), v_note);
    update public.tasks set status = 'doing' where id = p_task_id;
  end if;
end;
$$;

revoke execute on all functions in schema private from public;
revoke execute on function public.preview_invite(text), public.join_team(text),
  public.set_reviewer(uuid, uuid), public.review_task(uuid, boolean, text) from public, anon;
grant execute on function public.preview_invite(text), public.join_team(text),
  public.set_reviewer(uuid, uuid), public.review_task(uuid, boolean, text) to authenticated;

-- ประวัติ: เพิ่มการเปลี่ยนผู้ตรวจ
create function private.log_reviewer_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.task_events (task_id, actor_id, type, from_value, to_value)
  values (new.id, auth.uid(), 'reviewer', old.reviewer_id::text, new.reviewer_id::text);
  return null;
end;
$$;
revoke execute on function private.log_reviewer_change() from public;
create trigger tasks_log_reviewer
  after update on public.tasks
  for each row when (old.reviewer_id is distinct from new.reviewer_id)
  execute function private.log_reviewer_change();
