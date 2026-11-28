import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ERR } from "@/lib/th";

/** ผู้ใช้ใหม่ต้องตั้งชื่อและสีก่อน แล้วจึงกลับมาหน้า next */
export async function requireProfile(next: string) {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("onboarded_at").eq("id", user.id).single();
  if (error) {
    console.error("[profile]", error.code, error.message);
    throw new Error(ERR.loadProfile);
  }
  if (!data.onboarded_at) redirect(`/welcome?next=${encodeURIComponent(next)}`);
  return user;
}
