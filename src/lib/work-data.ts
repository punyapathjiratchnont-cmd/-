import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { Member, TeamTask, WorkProject } from "@/lib/work";

/** โปรเจกต์ สมาชิก และงานของทุกทีมที่ฉันอยู่ (RLS กรองให้) */
export async function loadWork() {
  if (!AUTH_ENABLED) redirect("/login");
  const user = await getCurrentUser();
  const supabase = await createClient();
  // งานที่เสร็จแล้วแสดงย้อนหลัง 14 วันพอ
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

  const [projects, members, tasks] = await Promise.all([
    supabase.from("projects").select("id, name, team_id").eq("archived", false).order("created_at"),
    supabase.from("team_members").select("team_id, user_id, profiles(display_name)").order("created_at"),
    supabase.from("tasks").select("*").is("deleted_at", null).or(`status.neq.done,completed_at.gte.${since}`).order("created_at").limit(500),
  ]);
  if (projects.error || members.error || tasks.error) {
    const error = (projects.error ?? members.error ?? tasks.error)!;
    console.error("[work] โหลดข้อมูลไม่สำเร็จ:", error.code, error.message);
    throw new Error("โหลดข้อมูลงานไม่สำเร็จ");
  }

  const people: Member[] = (
    members.data as unknown as { team_id: string; user_id: string; profiles: { display_name: string } | null }[]
  ).map((m) => ({ team_id: m.team_id, user_id: m.user_id, name: m.profiles?.display_name ?? "สมาชิก" }));
  const visible = new Set(projects.data.map((p) => p.id));

  return {
    user,
    projects: projects.data as WorkProject[],
    members: people,
    tasks: (tasks.data as TeamTask[]).filter((t) => visible.has(t.project_id)),
    names: Object.fromEntries(people.map((m) => [m.user_id, m.name])) as Record<string, string>,
  };
}
