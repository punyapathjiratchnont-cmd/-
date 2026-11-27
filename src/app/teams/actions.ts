"use server";

// ทุก action ทำงานในสิทธิ์ของผู้ใช้ — การอนุญาตจริงตัดสินที่ RLS ในฐานข้อมูล
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

type DbResult = { error: { code?: string; message: string } | null; count?: number | null };

/** แปลงผลจากฐานข้อมูลเป็นข้อความ — count 0 = RLS ไม่ให้ทำ หรือรายการหายไปแล้ว */
function failure({ error, count }: DbResult): string | null {
  if (error) {
    if (error.message.includes("ผู้ดูแล")) return error.message;
    if (error.code === "23505") return "มีรายการนี้อยู่แล้ว";
    if (error.code === "23514") return "ข้อมูลไม่ถูกต้อง (ชื่อต้องมี 1–80 ตัวอักษร)";
    return "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง";
  }
  return count === 0 ? "ไม่มีสิทธิ์ทำรายการนี้ หรือรายการถูกลบไปแล้ว" : null;
}

function done(result: DbResult, message?: string): FormState {
  const error = failure(result);
  if (error) return { error };
  refresh();
  return { message };
}

export async function createTeam(_prev: FormState, formData: FormData): Promise<FormState> {
  await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_team", { p_name: text(formData, "name") });
  if (error) return { error: failure({ error })! };
  redirect(`/teams/${data}`);
}

export async function acceptInvitation(_prev: FormState, formData: FormData): Promise<FormState> {
  await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invitation", { p_invitation_id: text(formData, "id") });
  if (error) return { error: "รับคำเชิญไม่สำเร็จ คำเชิญอาจถูกยกเลิกแล้ว" };
  redirect(`/teams/${data}`);
}

export async function createProject(_prev: FormState, formData: FormData): Promise<FormState> {
  await getCurrentUser();
  const supabase = await createClient();
  return done(
    await supabase.from("projects").insert({ team_id: text(formData, "teamId"), name: text(formData, "name") }),
  );
}

export async function setProjectArchived(_prev: FormState, formData: FormData): Promise<FormState> {
  await getCurrentUser();
  const supabase = await createClient();
  return done(
    await supabase
      .from("projects")
      .update({ archived: text(formData, "archived") === "true" }, { count: "exact" })
      .eq("id", text(formData, "id")),
  );
}

export async function inviteMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const email = text(formData, "email").toLowerCase();
  const supabase = await createClient();
  return done(
    await supabase
      .from("team_invitations")
      .insert({ team_id: text(formData, "teamId"), email, invited_by: user.id }),
    `เชิญ ${email} แล้ว บอกเพื่อนให้เข้าสู่ระบบด้วยอีเมลนี้ (ระบบยังไม่ส่งอีเมลเชิญ)`,
  );
}

export async function cancelInvitation(_prev: FormState, formData: FormData): Promise<FormState> {
  await getCurrentUser();
  const supabase = await createClient();
  return done(
    await supabase.from("team_invitations").delete({ count: "exact" }).eq("id", text(formData, "id")),
  );
}

export async function setAdmin(_prev: FormState, formData: FormData): Promise<FormState> {
  await getCurrentUser();
  const supabase = await createClient();
  return done(
    await supabase
      .from("team_members")
      .update({ is_admin: text(formData, "isAdmin") === "true" }, { count: "exact" })
      .eq("id", text(formData, "id")),
  );
}

export async function removeMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const userId = text(formData, "userId");
  const supabase = await createClient();
  const result = await supabase
    .from("team_members")
    .delete({ count: "exact" })
    .eq("team_id", text(formData, "teamId"))
    .eq("user_id", userId);
  // ออกจากทีมเอง → หน้านี้ดูไม่ได้แล้ว
  if (!failure(result) && userId === user.id) redirect("/teams");
  return done(result);
}

export async function deleteTeam(_prev: FormState, formData: FormData): Promise<FormState> {
  await getCurrentUser();
  const supabase = await createClient();
  const result = await supabase.from("teams").delete({ count: "exact" }).eq("id", text(formData, "teamId"));
  const error = failure(result);
  if (error) return { error };
  redirect("/teams");
}
