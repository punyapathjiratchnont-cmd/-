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
