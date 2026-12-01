"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { parseForm } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { ERR } from "@/lib/th";

/** สีอวาตาร์ในทีม (4 โทน) ตามสีบัตรที่เลือก */
const AVATAR_OF = { purple: "brand", red: "todo", green: "done", sky: "brand", yellow: "pending", navy: "brand", orange: "pending" } as const;

const TEAM_ACCESS_CODE = (process.env.TEAM_ACCESS_CODE ?? "2481012").trim();

/** บันทึกบัตรสมาชิก: ข้อมูลส่วนตัวเก็บใน profile_details แล้วไปขั้นตอนกรอกรหัสเข้าทีมต่อ */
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
      card_color: d.cardColor,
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
    .update({ display_name: d.name, avatar_color: AVATAR_OF[d.cardColor] })
    .eq("id", user.id);
  if (error) return { error: error.code === "23514" ? ERR.needName : ERR.generic };
  revalidatePath("/members");
  // ยังไม่ตั้ง onboarded_at — ต้องกรอกรหัสเข้าทีมและเป้าหมายในชีวิตให้ครบก่อน
  return { message: "ok" };
}

/** ตรวจรหัสเข้าทีม 7 หลักฝั่งเซิร์ฟเวอร์ (เฉพาะรหัส 2481012 เท่านั้น) */
export async function verifyTeamCode(_prev: FormState, formData: FormData): Promise<FormState> {
  await getCurrentUser();
  const code = String(formData.get("teamCode") ?? "").trim();
  if (code !== TEAM_ACCESS_CODE) {
    return { error: "รหัสเข้าทีมไม่ถูกต้อง กรุณาตรวจสอบกับเพื่อนในทีมแล้วลองใหม่" };
  }
  return { message: "ok" };
}

/** จบขั้นตอนสมัครสมาชิก: ตรวจรหัสเข้าทีมซ้ำ + ดึงเข้าทีมหลัก + บันทึกเป้าหมายในชีวิต + เปิดใช้งานบัญชี */
export async function completeOnboarding(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const code = String(formData.get("teamCode") ?? "").trim();
  if (code !== TEAM_ACCESS_CODE) {
    return { error: "รหัสเข้าทีมไม่ถูกต้อง กรุณากรอกรหัสใหม่" };
  }

  const lifeGoal = String(formData.get("lifeGoal") ?? "").trim();
  if (lifeGoal.length < 2) {
    return { error: "ช่วยเขียนเป้าหมายในชีวิตของคุณอย่างน้อย 2 ตัวอักษรนะ" };
  }
  if (lifeGoal.length > 500) {
    return { error: "เป้าหมายยาวเกินไป (ไม่เกิน 500 ตัวอักษร)" };
  }

  const supabase = await createClient();

  // พาเข้าทีมหลักอัตโนมัติ (ถ้ายังไม่ได้รัน SQL join_main_team จะ log ไว้แต่ไม่ขวางการใช้งาน)
  const join = await supabase.rpc("join_main_team", { p_code: code });
  if (join.error && join.error.code !== "PGRST202") {
    console.error("[join_main_team]", join.error.code, join.error.message);
    if (/[ก-๙]/.test(join.error.message)) return { error: join.error.message };
  }

  // บันทึกเป้าหมายในชีวิตลง profile_details
  const goalUpdate = await supabase
    .from("profile_details")
    .update({ life_goal: lifeGoal, updated_at: new Date().toISOString() })
    .eq("user_id", user.id);
  if (goalUpdate.error && goalUpdate.error.code !== "PGRST204" && goalUpdate.error.code !== "42703") {
    console.error("[life_goal]", goalUpdate.error.code, goalUpdate.error.message);
    return { error: ERR.generic };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) return { error: ERR.generic };

  revalidatePath("/members");
  return { message: "ok" };
}

/** อัปเดตเป้าหมายในชีวิตจากหน้าโปรไฟล์ */
export async function updateLifeGoal(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const lifeGoal = String(formData.get("lifeGoal") ?? "").trim();
  if (lifeGoal.length < 2) return { error: "ช่วยเขียนเป้าหมายในชีวิตอย่างน้อย 2 ตัวอักษรนะ" };
  if (lifeGoal.length > 500) return { error: "เป้าหมายยาวเกินไป (ไม่เกิน 500 ตัวอักษร)" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profile_details")
    .update({ life_goal: lifeGoal, updated_at: new Date().toISOString() })
    .eq("user_id", user.id);
  if (error) {
    console.error("[update_life_goal]", error.code, error.message);
    return { error: ERR.generic };
  }
  revalidatePath("/members");
  return { message: "บันทึกเป้าหมายแล้ว" };
}
