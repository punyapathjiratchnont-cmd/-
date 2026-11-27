"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";

export async function saveProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: String(formData.get("name") ?? "").trim(),
      avatar_color: String(formData.get("color") ?? "brand"),
      onboarded_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error) return { error: error.code === "23514" ? "ชื่อต้องมี 1–80 ตัวอักษร" : "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" };
  redirect(safePath(formData.get("next")));
}
