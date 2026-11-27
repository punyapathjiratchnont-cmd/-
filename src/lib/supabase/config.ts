/** ค่าสาธารณะของ Supabase — คีย์แบบ publishable ใส่ฝั่งเบราว์เซอร์ได้ เพราะข้อมูลกันด้วย RLS */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** ยังไม่ใส่ค่าใน .env.local = ปิดระบบล็อคอิน (หน้าส่วนตัวยังใช้ได้ หน้าทีมใช้ไม่ได้) */
export const AUTH_ENABLED = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** คีย์เก็บข้อมูล to-do ในเบราว์เซอร์ (ใช้จนกว่างานจะย้ายเข้าฐานข้อมูลในขั้นที่ 2) */
export const GUEST_KEY = "guest";
