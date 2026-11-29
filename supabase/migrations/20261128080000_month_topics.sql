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
