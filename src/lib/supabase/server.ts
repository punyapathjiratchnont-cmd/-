import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";

/** client ที่ทำงานในสิทธิ์ของผู้ใช้ที่ล็อคอิน (RLS มีผลทุกคำสั่ง) — สร้างใหม่ทุก request */
export async function createClient() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Component เขียน cookie ไม่ได้ — proxy.ts ต่ออายุ session ให้อยู่แล้ว
        }
      },
    },
  });
}
