-- รันไฟล์นี้ไฟล์เดียวใน SQL Editor (บัตรสมาชิก + สีบัตร + ดักข้อมูลมั่ว + ให้ทีมดูบัตรได้) รันซ้ำได้ไม่ error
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

notify pgrst, 'reload schema';

-- สีบัตรสมาชิกที่ผู้ใช้เลือกตอนออกบัตร (รันซ้ำได้)
alter table public.profile_details
  add column if not exists card_color text not null default 'green'
    constraint profile_details_card_color check (card_color in ('purple', 'red', 'green', 'sky', 'yellow', 'navy', 'orange'));
grant insert (card_color), update (card_color) on public.profile_details to authenticated;
notify pgrst, 'reload schema';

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
notify pgrst, 'reload schema';

-- บัตรสมาชิก: เพื่อนร่วมทีมดูข้อมูลและรูปได้ (อ่านอย่างเดียว แก้/ลบได้เฉพาะเจ้าของ)
-- เขียนให้รันซ้ำได้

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

notify pgrst, 'reload schema';
