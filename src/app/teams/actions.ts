"use server";

// ทุก action ทำงานในสิทธิ์ของผู้ใช้ — การอนุญาตจริงตัดสินที่ RLS ในฐานข้อมูล
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { parseForm } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { ERR, MSG } from "@/lib/th";

type DbResult = { error: { code?: string; message: string } | null; count?: number | null };

/** แปลงผลจากฐานข้อมูลเป็นข้อความ — count 0 = RLS ไม่ให้ทำ หรือรายการหายไปแล้ว */
function failure({ error, count }: DbResult): string | null {
  if (error) {
    if (/[ก-๙]/.test(error.message)) return error.message;
    if (error.code === "23505") return ERR.duplicate;
    if (error.code === "23514") return ERR.needName;
    return ERR.generic;
  }
  return count === 0 ? ERR.noPermission : null;
}

function done(result: DbResult, message?: string): FormState {
  const error = failure(result);
  if (error) return { error };
  refresh();
  return { message };
}

export async function createTeam(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("createTeam", formData);
  if (!parsed.ok) return { error: parsed.error };
  await getCurrentUser();
  const { data, error } = await (await createClient()).rpc("create_team", { p_name: parsed.data.name });
  if (error) return { error: failure({ error })! };
  redirect(`/teams/${data}`);
}

export async function joinTeam(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("join", formData);
  if (!parsed.ok) return { error: parsed.error };
  await getCurrentUser();
  const { data, error } = await (await createClient()).rpc("join_team", { p_token: parsed.data.token });
  if (error) return { error: ERR.inviteDead };
  redirect(`/teams/${data}`);
}

export async function createProject(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("createProject", formData);
  if (!parsed.ok) return { error: parsed.error };
  await getCurrentUser();
  return done(await (await createClient()).from("projects").insert({ team_id: parsed.data.teamId, name: parsed.data.name }));
}

export async function setProjectArchived(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("archiveProject", formData);
  if (!parsed.ok) return { error: parsed.error };
  await getCurrentUser();
  return done(await (await createClient()).from("projects").update({ archived: parsed.data.archived }, { count: "exact" }).eq("id", parsed.data.id));
}

export async function createInviteLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("teamId", formData);
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  return done(await (await createClient()).from("team_invite_links").insert({ team_id: parsed.data.teamId, created_by: user.id }));
}

export async function deleteInviteLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("linkId", formData);
  if (!parsed.ok) return { error: parsed.error };
  await getCurrentUser();
  return done(await (await createClient()).from("team_invite_links").delete({ count: "exact" }).eq("id", parsed.data.id));
}

export async function setAdmin(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("setAdmin", formData);
  if (!parsed.ok) return { error: parsed.error };
  await getCurrentUser();
  return done(await (await createClient()).from("team_members").update({ is_admin: parsed.data.isAdmin }, { count: "exact" }).eq("id", parsed.data.id));
}

export async function removeMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("removeMember", formData);
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const result = await (await createClient())
    .from("team_members")
    .delete({ count: "exact" })
    .eq("team_id", parsed.data.teamId)
    .eq("user_id", parsed.data.userId);
  // ออกจากทีมเอง → หน้านี้ดูไม่ได้แล้ว
  if (!failure(result) && parsed.data.userId === user.id) redirect("/teams");
  return done(result);
}

export async function setDailyTime(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("dailyTime", formData);
  if (!parsed.ok) return { error: parsed.error };
  await getCurrentUser();
  return done(
    await (await createClient()).from("teams").update({ daily_time: parsed.data.dailyTime }, { count: "exact" }).eq("id", parsed.data.teamId),
    MSG.dailyTimeSaved,
  );
}

export async function deleteTeam(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("teamId", formData);
  if (!parsed.ok) return { error: parsed.error };
  await getCurrentUser();
  const result = await (await createClient()).from("teams").delete({ count: "exact" }).eq("id", parsed.data.teamId);
  const error = failure(result);
  if (error) return { error };
  redirect("/teams");
}
