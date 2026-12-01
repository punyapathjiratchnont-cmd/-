// ตรรกะล้วน ๆ ของเป้าหมาย/โปรเจกต์ (ไม่มี import เพื่อทดสอบด้วย node ได้ตรง ๆ)

export const MAX_DEPTH = 4;
export const STATUSES = ["planning", "doing", "done", "cancelled"] as const;
export const HEALTHS = ["normal", "risk", "late"] as const;
export const UPDATE_HEALTHS = ["on_track", "at_risk", "off_track", "none"] as const;
export type PlanStatus = (typeof STATUSES)[number];
export type Health = (typeof HEALTHS)[number];
export type UpdateHealth = (typeof UPDATE_HEALTHS)[number];

export const UPDATE_HEALTH_LABEL: Record<UpdateHealth, string> = {
  on_track: "ตามแผน",
  at_risk: "เสี่ยง",
  off_track: "ช้ากว่าแผน",
  none: "ยังไม่มีอัปเดต",
};

/** แปลง ISO UTC timestamp หรือ YYYY-MM-DD ให้เป็นวันที่ตามเวลาไทย (Asia/Bangkok) */
function toBkkKey(isoOrKey: string): string {
  if (!isoOrKey.includes("T")) return isoOrKey.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(isoOrKey));
}

export function daysBetween(fromIsoOrKey: string, toKey: string): number {
  const fromKey = toBkkKey(fromIsoOrKey);
  return Math.floor((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / 86_400_000);
}

/**
 * สุขภาพโปรเจกต์จากอัปเดตล่าสุด:
 * - ไม่มีอัปเดต หรือเลยรอบอัปเดต (update_every_days) → "none" (สีเทา) + overdue = true
 * - มีอัปเดตในรอบ → ใช้ค่า health ของอัปเดตล่าสุด (on_track / at_risk / off_track)
 */
export function projectUpdateHealth<U extends { project_id: string; health?: "on_track" | "at_risk" | "off_track" | null; created_at: string }>(
  project: { id: string; update_every_days: number; status: PlanStatus },
  updates: U[],
  today: string,
): { health: UpdateHealth; latest: U | null; overdue: boolean; daysSince: number | null } {
  const latest = updates.find((u) => u.project_id === project.id) ?? null;
  if (!latest) {
    const overdue = project.status !== "done" && project.status !== "cancelled";
    return { health: "none", latest: null, overdue, daysSince: null };
  }
  const daysSince = Math.max(0, daysBetween(latest.created_at, today));
  const overdue = project.status !== "done" && project.status !== "cancelled" && daysSince > (project.update_every_days || 7);
  if (overdue) {
    return { health: "none", latest, overdue: true, daysSince };
  }
  return { health: latest.health ?? "on_track", latest, overdue: false, daysSince };
}

/**
 * เป้าหมายแสดงสุขภาพรวมจากโปรเจกต์ข้างใต้:
 * ถ้ามีโปรเจกต์ใดสีเทา ("none") → ขึ้นสีเทาทันที
 * มิฉะนั้นเรียงความรุนแรง off_track > at_risk > on_track
 */
export function goalUpdateHealth<
  P extends { id: string; goal_id: string | null; archived: boolean; status: PlanStatus; update_every_days: number },
  U extends { project_id: string; health?: "on_track" | "at_risk" | "off_track" | null; created_at: string },
>(goalId: string, projects: P[], updates: U[], today: string): UpdateHealth {
  const children = projects.filter((p) => !p.archived && p.goal_id === goalId && p.status !== "cancelled");
  if (!children.length) return "none";
  const states = children.map((p) => projectUpdateHealth(p, updates, today).health);
  if (states.includes("none")) return "none";
  if (states.includes("off_track")) return "off_track";
  if (states.includes("at_risk")) return "at_risk";
  return "on_track";
}

/** ความคืบหน้าของหมุดหมาย: คำนวณจากสัดส่วนงานที่ผูกกับหมุดหมาย (ต้องมีอย่างน้อย 1 งานจึงแสดง %) */
export function milestoneProgress<T extends { milestone_id?: string | null; done_at: string | null }>(milestoneId: string, tasks: T[]) {
  const linked = tasks.filter((t) => t.milestone_id === milestoneId);
  const total = linked.length;
  const done = linked.filter((t) => Boolean(t.done_at)).length;
  return { total, done, pct: total > 0 ? Math.round((done / total) * 100) : null };
}

export type BurnupPoint = { date: string; scope: number; done: number };

/** คำนวณกราฟขอบเขตกับงานเสร็จตามเวลา + ประมาณวันคาดว่าจะเสร็จ */
export function projectBurnup<T extends { done_at: string | null; created_at?: string | null }>(
  tasks: T[],
  projectCreatedAt: string,
  today: string,
): { points: BurnupPoint[]; projectedDate: string | null } {
  const createdKey = toBkkKey(projectCreatedAt);
  const startKey = createdKey <= today ? createdKey : today;
  const spanDays = Math.max(1, daysBetween(startKey, today));
  const steps = Math.min(8, Math.max(2, spanDays + 1));
  const points: BurnupPoint[] = [];

  for (let i = 0; i < steps; i++) {
    const offset = Math.round((spanDays * i) / (steps - 1));
    const d = new Date(`${startKey}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + offset);
    const key = d.toISOString().slice(0, 10);
    const scope = tasks.filter((t) => (t.created_at ? toBkkKey(t.created_at) <= key : true)).length;
    const done = tasks.filter((t) => Boolean(t.done_at) && toBkkKey(t.done_at!) <= key).length;
    points.push({ date: key, scope, done });
  }

  const total = tasks.length;
  const doneNow = tasks.filter((t) => Boolean(t.done_at)).length;
  const remaining = total - doneNow;
  let projectedDate: string | null = null;
  if (total > 0 && remaining === 0) {
    projectedDate = today;
  } else if (doneNow > 0 && remaining > 0) {
    const velocity = doneNow / Math.max(1, spanDays);
    const extraDays = Math.min(365, Math.ceil(remaining / velocity));
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + extraDays);
    projectedDate = d.toISOString().slice(0, 10);
  }
  return { points, projectedDate };
}

export type GoalNode = { id: string; parent_id: string | null; archived: boolean; status: PlanStatus };
export type ProjectNode = { id: string; goal_id: string | null; archived: boolean; status: PlanStatus };
export type TaskNode = { id: string; project_id: string | null; done_at: string | null; due_date: string | null; deadline: string | null; is_blocked: boolean };
export type Stats = { done: number; total: number; overdue: number; blocked: number };

export const isOverdue = (t: TaskNode, today: string) => {
  const due = t.deadline ?? t.due_date;
  return !t.done_at && due !== null && due < today;
};

export function statsOf(tasks: TaskNode[], today: string): Stats {
  return {
    total: tasks.length,
    done: tasks.filter((t) => t.done_at).length,
    overdue: tasks.filter((t) => isOverdue(t, today)).length,
    blocked: tasks.filter((t) => !t.done_at && t.is_blocked).length,
  };
}

export const percent = (s: Pick<Stats, "done" | "total">) => (s.total ? Math.round((s.done / s.total) * 100) : 0);

/** เกินกำหนด = ล่าช้า, มีงานติดขัด = เสี่ยง — ค่าที่ตั้งเองชนะเสมอ */
export function healthOf(s: Stats, targetDate: string | null, status: PlanStatus, override: Health | null, today: string): Health {
  if (override) return override;
  if (status === "done" || status === "cancelled") return "normal";
  if (s.overdue > 0 || (targetDate !== null && targetDate < today && (s.total === 0 || s.done < s.total))) return "late";
  return s.blocked > 0 ? "risk" : "normal";
}

/**
 * โครงต้นไม้ที่ตัดของเก็บถาวรออก: ลูกของเป้าหมายที่เก็บแล้วเลื่อนขึ้นไปหาชั้นบนที่ยังอยู่
 * งานของโปรเจกต์ที่เก็บแล้วกลายเป็นงานโดด ๆ (ข้อมูลจริงไม่ถูกตัด จึงเลิกทำได้ครบ)
 */
export function buildTree<G extends GoalNode, P extends ProjectNode, T extends TaskNode>(goals: G[], projects: P[], tasks: T[], today = "9999-12-31") {
  const goalById = new Map(goals.map((g) => [g.id, g]));
  const alive = (id: string | null) => {
    const seen = new Set<string>();
    let cursor = id;
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      const g = goalById.get(cursor);
      if (!g) return null;
      if (!g.archived) return g.id;
      cursor = g.parent_id;
    }
    return null;
  };

  const liveGoals = goals.filter((g) => !g.archived);
  const liveProjects = projects.filter((p) => !p.archived);
  const liveIds = new Set(liveProjects.map((p) => p.id));

  const childGoals = (parent: string | null) => liveGoals.filter((g) => alive(g.parent_id) === parent);
  const projectsOf = (goalId: string | null) => liveProjects.filter((p) => alive(p.goal_id) === goalId);
  const tasksOf = (projectId: string) => tasks.filter((t) => t.project_id === projectId);
  const looseTasks = () => tasks.filter((t) => !t.project_id || !liveIds.has(t.project_id));
  const projectStats = (projectId: string) => statsOf(tasksOf(projectId), today);

  const goalTasks = (goalId: string, seen = new Set<string>()): T[] => {
    if (seen.has(goalId)) return [];
    seen.add(goalId);
    return [
      // โปรเจกต์ที่ยกเลิกไม่นับในความคืบหน้า
      ...projectsOf(goalId).filter((p) => p.status !== "cancelled").flatMap((p) => tasksOf(p.id)),
      ...childGoals(goalId).filter((g) => g.status !== "cancelled").flatMap((g) => goalTasks(g.id, seen)),
    ];
  };

  return { childGoals, projectsOf, tasksOf, looseTasks, projectStats, goalStats: (id: string) => statsOf(goalTasks(id), today) };
}

/** ย้าย id (null = สร้างใหม่) ไปไว้ใต้ parentId ได้ไหม — ฐานข้อมูลตรวจซ้ำอีกชั้น */
export function canNest(goals: Pick<GoalNode, "id" | "parent_id">[], id: string | null, parentId: string): boolean {
  const byId = new Map(goals.map((g) => [g.id, g]));
  let cursor: string | null = parentId;
  let above = 0;
  while (cursor) {
    if (cursor === id) return false;
    above += 1;
    if (above >= MAX_DEPTH) return false;
    cursor = byId.get(cursor)?.parent_id ?? null;
  }
  const height = (root: string, level: number): number =>
    level >= MAX_DEPTH + 1 ? level : Math.max(level, ...goals.filter((g) => g.parent_id === root).map((g) => height(g.id, level + 1)));
  return above + (id ? height(id, 1) : 1) <= MAX_DEPTH;
}

/** UUID v4 ฝั่งเบราว์เซอร์ (ใช้ตอนแสดงผลทันทีก่อนเซิร์ฟเวอร์ตอบ) */
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
