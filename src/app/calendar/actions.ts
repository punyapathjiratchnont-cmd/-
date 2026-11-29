"use server";

// ปฏิทินทีม: สิทธิ์ (ต้องอยู่ในทีม) บังคับด้วย RLS ที่นี่ตรวจข้อมูลด้วย schema ชุดเดียวกับฟอร์ม
import type { FormState } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import { teamWrite } from "@/lib/team-write";

type DB = Awaited<ReturnType<typeof createClient>>;

export async function createGoal(_prev: FormState, form: FormData) {
  return teamWrite("createGoal", form, (db, d) => db.from("team_goals").insert({ team_id: d.teamId, name: d.name, color: d.color }).select("id"));
}
export async function updateGoal(_prev: FormState, form: FormData) {
  return teamWrite("updateGoal", form, (db, d) => db.from("team_goals").update({ name: d.name, color: d.color }).eq("id", d.id).select("id"));
}
export async function deleteGoal(_prev: FormState, form: FormData) {
  return teamWrite("calendarId", form, (db, d) => db.from("team_goals").delete().eq("id", d.id).select("id"));
}
const DEFAULT_GOAL_NAME = "งานย่อยทั่วไป";

/** หาหรือสร้าง goal ตามชื่อแผนใหญ่ + สีไฮไลท์ที่เลือก */
async function resolveGoalId(db: DB, teamId: string, goalName: string, color: string) {
  const targetName = (goalName || DEFAULT_GOAL_NAME).slice(0, 120);
  const existing = await db.from("team_goals").select("id, name, color").eq("team_id", teamId);
  if (existing.error) return { id: null as string | null, error: existing.error };

  const match = existing.data?.find((g) => g.name.trim() === targetName && g.color === color);
  if (match) return { id: match.id, error: null };

  const created = await db
    .from("team_goals")
    .insert({ team_id: teamId, name: targetName, color })
    .select("id")
    .single();
  if (created.error || !created.data) return { id: null as string | null, error: created.error };
  return { id: created.data.id, error: null };
}

export async function createPoint(_prev: FormState, form: FormData) {
  return teamWrite("createPoint", form, async (db, d) => {
    const resolved = await resolveGoalId(db, d.teamId, d.goalName, d.color);
    if (resolved.error || !resolved.id) return { data: null, error: resolved.error };
    return db.from("checkpoints").insert({ goal_id: resolved.id, title: d.title, due_date: d.date }).select("id");
  });
}
export async function updatePoint(_prev: FormState, form: FormData) {
  return teamWrite("updatePoint", form, async (db, d) => {
    const resolved = await resolveGoalId(db, d.teamId, d.goalName, d.color);
    if (resolved.error || !resolved.id) return { data: null, error: resolved.error };
    return db
      .from("checkpoints")
      .update({ goal_id: resolved.id, title: d.title, due_date: d.date })
      .eq("id", d.id)
      .select("id");
  });
}
export async function setPointDone(_prev: FormState, form: FormData) {
  return teamWrite("pointDone", form, (db, d) => db.from("checkpoints").update({ done_at: d.done ? new Date().toISOString() : null }).eq("id", d.id).select("id"));
}
export async function deletePoint(_prev: FormState, form: FormData) {
  return teamWrite("calendarId", form, (db, d) => db.from("checkpoints").delete().eq("id", d.id).select("id"));
}
export async function createTopic(_prev: FormState, form: FormData) {
  return teamWrite("createTopic", form, (db, d) => db.from("month_topics").insert({ team_id: d.teamId, month: `${d.month.slice(0, 7)}-01`, title: d.title }).select("id"));
}
export async function updateTopic(_prev: FormState, form: FormData) {
  return teamWrite("updateTopic", form, (db, d) => db.from("month_topics").update({ title: d.title }).eq("id", d.id).select("id"));
}
export async function deleteTopic(_prev: FormState, form: FormData) {
  return teamWrite("calendarId", form, (db, d) => db.from("month_topics").delete().eq("id", d.id).select("id"));
}
