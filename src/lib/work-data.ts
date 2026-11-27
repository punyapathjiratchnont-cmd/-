import "server-only";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { Member, Participant, TeamTask, WorkProject } from "@/lib/work";

export type Team = { id: string; name: string; daily_time: string };

/** ทีม โปรเจกต์ สมาชิก และงานของทุกทีมที่ฉันอยู่ (RLS กรองให้) */
export async function loadWork(next = "/my") {
  if (!AUTH_ENABLED) redirect("/login");
  const user = await requireProfile(next);
  const supabase = await createClient();
  // งานที่เสร็จแล้วแสดงย้อนหลัง 14 วันพอ
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

  const [teams, projects, members, tasks, items, parts] = await Promise.all([
    supabase.from("teams").select("id, name, daily_time").order("created_at"),
    supabase.from("projects").select("id, name, team_id").eq("archived", false).order("created_at"),
    supabase.from("team_members").select("team_id, user_id, profiles(display_name, avatar_color)").order("created_at"),
    supabase.from("tasks").select("*").is("deleted_at", null).or(`status.neq.done,completed_at.gte.${since}`).order("created_at").limit(800),
    supabase.from("checklist_items").select("task_id, done").limit(5000),
    supabase.from("task_participants").select("task_id, user_id, role, done").limit(5000),
  ]);
  const error = teams.error ?? projects.error ?? members.error ?? tasks.error ?? items.error ?? parts.error;
  if (error) {
    console.error("[work] โหลดข้อมูลไม่สำเร็จ:", error.code, error.message);
    throw new Error("โหลดข้อมูลงานไม่สำเร็จ");
  }

  const rows = (members.data ?? []) as unknown as {
    team_id: string;
    user_id: string;
    profiles: { display_name: string; avatar_color: string } | null;
  }[];
  const people: Member[] = rows.map((m) => ({ team_id: m.team_id, user_id: m.user_id, name: m.profiles?.display_name ?? "สมาชิก" }));
  const visible = new Set((projects.data ?? []).map((p) => p.id));
  const all = ((tasks.data ?? []) as TeamTask[]).filter((t) => visible.has(t.project_id));
  const participants = (parts.data ?? []) as Participant[];

  // ความคืบหน้า: แบ่งงานย่อย = งานลูก, ทุกคนทำเหมือนกัน = คนที่ติ๊กแล้ว, งานอื่น = เช็กลิสต์
  const progress: Record<string, { done: number; total: number }> = {};
  const bump = (key: string, isDone: boolean) => {
    const entry = (progress[key] ??= { done: 0, total: 0 });
    entry.total++;
    if (isDone) entry.done++;
  };
  const byId = new Map(all.map((t) => [t.id, t]));
  for (const t of all) if (t.parent_id) bump(t.parent_id, t.status === "done");
  for (const p of participants) if (p.role === "member" && byId.get(p.task_id)?.task_type === "checklist") bump(p.task_id, p.done);
  for (const item of items.data ?? []) {
    const type = byId.get(item.task_id)?.task_type;
    if (type !== "split" && type !== "checklist") bump(item.task_id, item.done);
  }

  return {
    user,
    teams: (teams.data ?? []) as Team[],
    projects: (projects.data ?? []) as WorkProject[],
    members: people,
    tasks: all,
    participants,
    names: Object.fromEntries(people.map((m) => [m.user_id, m.name])) as Record<string, string>,
    colors: Object.fromEntries(rows.map((m) => [m.user_id, m.profiles?.avatar_color ?? "todo"])) as Record<string, string>,
    progress,
  };
}

/** จำนวนแจ้งเตือนที่ยังไม่อ่าน (0 ถ้าไม่ได้ล็อกอิน) */
export async function unreadCount(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  return count ?? 0;
}
