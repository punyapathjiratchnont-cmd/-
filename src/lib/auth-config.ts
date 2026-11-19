/**
 * สวิตช์เปิด/ปิดระบบล็อคอิน
 * - false: เข้า /calendar ได้เลยโดยไม่ต้องล็อคอิน และซ่อนปุ่มเข้าสู่ระบบ (ใช้ตอนพัฒนาส่วนอื่น)
 * - true : บังคับล็อคอินด้วย Google ตามเดิม
 * โค้ดล็อคอินทั้งหมด (auth.ts, หน้า /login, API route) ยังอยู่ครบ แค่พลิกค่านี้เป็น true
 */
export const AUTH_ENABLED = false;

/** คีย์ที่ใช้เก็บโน้ตใน localStorage ตอนไม่ได้ล็อคอิน */
export const GUEST_KEY = "guest";
