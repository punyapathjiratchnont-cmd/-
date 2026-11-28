"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { parseForm } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { ERR } from "@/lib/th";

/** บันทึกบัตรสมาชิก: ข้อมูลส่วนตัวเก็บใน profile_details (เจ้าของเห็นคนเดียว) แล้วจึงเปิดใช้บัญชี */
export async function saveProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("profile", formData);
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data;
  const user = await getCurrentUser();
  const supabase = await createClient();

  // บังคับมีรูปจริง ไม่เชื่อแค่ค่าจากฟอร์ม
  const photos = await supabase.storage.from("id-photos").list(user.id);
  if (!photos.data?.some((f) => f.name === "photo.jpg")) return { error: ERR.needPhoto };

  const details = await supabase.from("profile_details").upsert(
    {
      user_id: user.id,
      birth_date: d.birthDate,
      gender: d.gender,
      phone: d.phone,
      school: d.school,
      photo_path: `${user.id}/photo.jpg`,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (details.error) {
    console.error("[card]", details.error.code, details.error.message);
    return { error: details.error.code === "PGRST205" ? ERR.cardNotReady : details.error.code === "23514" ? ERR.invalid : ERR.generic };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: d.name, avatar_color: d.color, onboarded_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) return { error: error.code === "23514" ? ERR.needName : ERR.generic };
  redirect(safePath(d.next));
}
