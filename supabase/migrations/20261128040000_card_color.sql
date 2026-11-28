-- สีบัตรสมาชิกที่ผู้ใช้เลือกตอนออกบัตร (รันซ้ำได้)
alter table public.profile_details
  add column if not exists card_color text not null default 'green'
    constraint profile_details_card_color check (card_color in ('purple', 'red', 'green', 'sky', 'yellow', 'navy', 'orange'));
grant insert (card_color), update (card_color) on public.profile_details to authenticated;
notify pgrst, 'reload schema';
