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
