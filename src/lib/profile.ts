import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** ผู้ใช้ใหม่ต้องตั้งชื่อและสีก่อน แล้วจึงกลับมาหน้า next */
export async function requireProfile(next: string) {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("onboarded_at").eq("id", user.id).single();
  if (error) {
    console.error("[profile]", error.code, error.message);
    throw new Error("โหลดโปรไฟล์ไม่สำเร็จ");
  }
  if (!data.onboarded_at) redirect(`/welcome?next=${encodeURIComponent(next)}`);
  return user;
}
