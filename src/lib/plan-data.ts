// ดึงข้อมูลเป้าหมาย/โปรเจกต์ ใช้ได้ทั้งเซิร์ฟเวอร์ (ดึงล่วงหน้า) และเบราว์เซอร์ — สิทธิ์ตรวจด้วย RLS
import type { SupabaseClient } from "@supabase/supabase-js";
import type { GoalNode, Health, ProjectNode, TaskNode } from "@/lib/plan";
import { ERR } from "@/lib/th";

export const PLAN_KEY = ["plan"] as const;

type Shared = { name: string; description: string; owner_id: string | null; target_date: string | null; health_override: Health | null };
export type Goal = GoalNode & Shared;
export type Project = ProjectNode & Shared & { update_every_days: number; created_at: string };
export type PlanItem = { id: string; title: string; done_at: string | null };
export type PlanTask = TaskNode & {
  title: string;
  /** สถานะตามระบบงาน (กองกลาง → ... → เสร็จ) */
  status?: "pool" | "pending" | "todo" | "doing" | "review" | "done";
  tag?: string | null;
  milestone_id?: string | null;
  created_at?: string;
  items: PlanItem[];
  assignees: string[];
};
export type Milestone = { id: string; project_id: string; name: string; due_date: string | null; done_at: string | null; sort_order?: number };
export type UpdateComment = { id: string; body: string; created_by: string | null; created_at: string };
export type ProjectUpdate = UpdateComment & {
  project_id: string;
  health?: "on_track" | "at_risk" | "off_track" | null;
  comments: UpdateComment[];
};
export type TodoDependency = { id: string; team_id: string; blocker_id: string; blocked_id: string };
export type SavedView = { id: string; team_id: string; name: string; filters: Record<string, unknown>; shared: boolean; created_by: string | null };
export type PlanData = {
  ready: boolean;
  /** โปรเจกต์ซ่อนของทีม ใช้แทน "ไม่มีโปรเจกต์" ตอนย้ายงาน */
  inboxId?: string | null;
  me: string;
  teamId: string | null;
  members: { id: string; name: string }[];
  goals: Goal[];
  projects: Project[];
  tasks: PlanTask[];
  milestones: Milestone[];
  updates: ProjectUpdate[];
  dependencies: TodoDependency[];
  savedViews: SavedView[];
};

const NOT_READY = new Set(["PGRST205", "PGRST200", "PGRST204", "42703", "42P01"]);

export async function fetchPlan(db: SupabaseClient, meId?: string): Promise<PlanData> {
  const me = meId ?? (await db.auth.getSession()).data.session?.user.id ?? "";
  const team = await db.from("teams").select("id").order("created_at").limit(1).maybeSingle();
  const teamId = (team.data?.id as string | undefined) ?? null;
  const empty: PlanData = {
    ready: true,
    me,
    teamId,
    members: [],
    goals: [],
    projects: [],
    tasks: [],
    milestones: [],
    updates: [],
    dependencies: [],
    savedViews: [],
  };
  if (!teamId) return empty;

  // งานอ่านจากตาราง tasks (ตัวเดียวกับหน้า To-do) — งานในโปรเจกต์ inbox = งานโดดๆ
  const inbox = await db.from("projects").select("id").eq("team_id", teamId).eq("is_inbox", true).maybeSingle();
  if (inbox.error && NOT_READY.has(inbox.error.code)) return { ...empty, ready: false };
  const inboxId = (inbox.data?.id as string | undefined) ?? null;
  const fetchTasks = () =>
    db
      .from("tasks")
      .select("id, title, project_id, milestone_id, status, owner_id, completed_at, due_date, deadline, is_blocked, created_at, projects!inner(team_id), checklist_items(id, title, done, created_at), task_participants(user_id)")
      .eq("projects.team_id", teamId)
      .is("deleted_at", null)
      .is("parent_id", null)
      .order("created_at")
      .order("created_at", { referencedTable: "checklist_items" })
      .limit(1000);

  const [goals, projects, tasks, members, depsRes, viewsRes] = await Promise.all([
    db.from("goals").select("id, parent_id, name, description, owner_id, target_date, status, health_override, archived").eq("team_id", teamId).order("created_at"),
    db.from("projects").select("id, goal_id, name, description, owner_id, target_date, status, health_override, archived, update_every_days, created_at").eq("team_id", teamId).eq("is_inbox", false).order("created_at"),
    fetchTasks(),
    db.from("team_members").select("user_id, profiles(display_name)").eq("team_id", teamId).order("created_at"),
    db.from("todo_dependencies").select("id, team_id, blocker_id, blocked_id").eq("team_id", teamId),
    db.from("saved_views").select("id, team_id, name, filters, shared, created_by").eq("team_id", teamId).order("created_at"),
  ]);
  for (const r of [goals, projects, tasks]) {
    if (r.error && NOT_READY.has(r.error.code)) return { ...empty, ready: false };
  }
  const projectIds = (projects.data ?? []).map((p) => p.id as string);
  const fetchUpdates = async () => {
    if (!projectIds.length) return { data: [], error: null };
    const rich = await db
      .from("project_updates")
      .select("id, project_id, body, health, created_by, created_at, project_update_comments(id, body, created_by, created_at)")
      .in("project_id", projectIds)
      .order("created_at", { ascending: false })
      .order("created_at", { referencedTable: "project_update_comments" })
      .limit(200);
    if (!rich.error || !NOT_READY.has(rich.error.code)) return rich;
    return db
      .from("project_updates")
      .select("id, project_id, body, created_by, created_at, project_update_comments(id, body, created_by, created_at)")
      .in("project_id", projectIds)
      .order("created_at", { ascending: false })
      .order("created_at", { referencedTable: "project_update_comments" })
      .limit(200);
  };
  const [milestones, updates] = await Promise.all([
    projectIds.length
      ? db.from("project_milestones").select("id, project_id, name, due_date, done_at").in("project_id", projectIds).order("due_date").order("created_at")
      : Promise.resolve({ data: [], error: null }),
    fetchUpdates(),
  ]);
  const failed = [goals, projects, tasks, members, milestones, updates].find((r) => r.error);
  if (failed?.error) {
    if (NOT_READY.has(failed.error.code)) return { ...empty, ready: false };
    console.error("[plan]", failed.error.code, failed.error.message);
    throw new Error(ERR.load);
  }

  type TaskRow = {
    id: string;
    title: string;
    project_id: string;
    milestone_id: string | null;
    status: string;
    owner_id: string | null;
    completed_at: string | null;
    due_date: string | null;
    deadline: string | null;
    is_blocked: boolean;
    created_at: string;
    checklist_items: { id: string; title: string; done: boolean; created_at: string }[];
    task_participants: { user_id: string }[];
  };
  type UpdateRow = Omit<ProjectUpdate, "comments"> & { project_update_comments: UpdateComment[] };
  type MemberRow = { user_id: string; profiles: { display_name: string } | null };
  return {
    ...empty,
    inboxId,
    members: ((members.data ?? []) as unknown as MemberRow[]).map((m) => ({ id: m.user_id, name: m.profiles?.display_name ?? "?" })),
    goals: (goals.data ?? []) as Goal[],
    projects: (projects.data ?? []) as Project[],
    tasks: ((tasks.data ?? []) as unknown as TaskRow[]).map((t) => ({
      id: t.id,
      title: t.title,
      project_id: t.project_id === inboxId ? null : t.project_id,
      milestone_id: t.milestone_id,
      status: t.status as PlanTask["status"],
      done_at: t.status === "done" ? (t.completed_at ?? t.created_at) : null,
      due_date: t.due_date,
      deadline: t.deadline,
      is_blocked: t.is_blocked,
      created_at: t.created_at,
      items: t.checklist_items.map((i) => ({ id: i.id, title: i.title, done_at: i.done ? i.created_at : null })),
      assignees: [...new Set([...(t.owner_id ? [t.owner_id] : []), ...t.task_participants.map((p) => p.user_id)])],
    })),
    milestones: (milestones.data ?? []) as Milestone[],
    updates: ((updates.data ?? []) as unknown as UpdateRow[]).map(({ project_update_comments, ...u }) => ({ ...u, comments: project_update_comments })),
    dependencies: depsRes.error ? [] : ((depsRes.data ?? []) as TodoDependency[]),
    savedViews: viewsRes.error ? [] : ((viewsRes.data ?? []) as SavedView[]),
  };
}

export type PlanEvent = { id: string; entity: string; action: "created" | "updated" | "deleted"; changes: Record<string, unknown>; actor_id: string | null; created_at: string };

export async function fetchPlanEvents(db: SupabaseClient, projectId: string): Promise<PlanEvent[]> {
  const { data } = await db
    .from("plan_events")
    .select("id, entity, action, changes, actor_id, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(30);
  return (data ?? []) as PlanEvent[];
}
