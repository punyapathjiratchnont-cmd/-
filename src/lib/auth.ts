import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AUTH_ENABLED, GUEST_KEY } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string };

/** คืนผู้ใช้ที่ล็อคอิน หรือ null (ไม่ redirect) — เรียกภายใต้ <Suspense> เท่านั้น */
export const getOptionalUser = cache(async (): Promise<CurrentUser | null> => {
  // บังคับให้อ่านตอน request (Cache Components ห้ามใช้ค่าสุ่มตอน prerender)
  await connection();
  if (!AUTH_ENABLED) return null;
  const supabase = await createClient();
  // getClaims ตรวจลายเซ็นของ token (ห้ามเชื่อ getSession ฝั่ง server)
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return null;
  return { id: data.claims.sub, email: data.claims.email ?? "" };
});

/** ใช้ในหน้าที่ต้องล็อคอิน: ถ้ายังไม่ล็อคอินจะเด้งไป /login */
export async function getCurrentUser(): Promise<CurrentUser> {
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  return user;
}

/** คีย์ข้อมูล to-do ในเบราว์เซอร์ — ยังใช้ "guest" เพื่อให้งานเดิมในเครื่องไม่หายไปจากหน้าจอ */
export async function getUserKey(): Promise<string> {
  if (AUTH_ENABLED) await getCurrentUser();
  return GUEST_KEY;
}
