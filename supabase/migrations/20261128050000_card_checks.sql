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
