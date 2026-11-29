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
