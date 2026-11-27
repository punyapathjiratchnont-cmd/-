import "server-only";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { Member, TeamTask, WorkProject } from "@/lib/work";

/** โปรเจกต์ สมาชิก และงานของทุกทีมที่ฉันอยู่ (RLS กรองให้) */
export async function loadWork() {
  if (!AUTH_ENABLED) redirect("/login");
  const user = await requireProfile("/my");
  const supabase = await createClient();
  // งานที่เสร็จแล้วแสดงย้อนหลัง 14 วันพอ
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

  const [projects, members, tasks, items] = await Promise.all([
    supabase.from("projects").select("id, name, team_id").eq("archived", false).order("created_at"),
    supabase.from("team_members").select("team_id, user_id, profiles(display_name, avatar_color)").order("created_at"),
    supabase.from("tasks").select("*").is("deleted_at", null).or(`status.neq.done,completed_at.gte.${since}`).order("created_at").limit(500),
    supabase.from("checklist_items").select("task_id, done").limit(5000),
  ]);
  if (projects.error || members.error || tasks.error || items.error) {
    const error = (projects.error ?? members.error ?? tasks.error ?? items.error)!;
    console.error("[work] โหลดข้อมูลไม่สำเร็จ:", error.code, error.message);
    throw new Error("โหลดข้อมูลงานไม่สำเร็จ");
  }

  const rows = members.data as unknown as {
    team_id: string;
    user_id: string;
    profiles: { display_name: string; avatar_color: string } | null;
  }[];
  const people: Member[] = rows.map((m) => ({ team_id: m.team_id, user_id: m.user_id, name: m.profiles?.display_name ?? "สมาชิก" }));
  // ความคืบหน้าเช็กลิสต์ต่อหนึ่งงาน
  const progress: Record<string, { done: number; total: number }> = {};
  for (const item of items.data) {
    const entry = (progress[item.task_id] ??= { done: 0, total: 0 });
    entry.total++;
    if (item.done) entry.done++;
  }
  const visible = new Set(projects.data.map((p) => p.id));

  return {
    user,
    projects: projects.data as WorkProject[],
    members: people,
    tasks: (tasks.data as TeamTask[]).filter((t) => visible.has(t.project_id)),
    names: Object.fromEntries(people.map((m) => [m.user_id, m.name])) as Record<string, string>,
    colors: Object.fromEntries(rows.map((m) => [m.user_id, m.profiles?.avatar_color ?? "todo"])) as Record<string, string>,
    progress,
  };
}
