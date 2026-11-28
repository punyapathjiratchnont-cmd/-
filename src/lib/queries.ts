// ฟังก์ชันดึงข้อมูลชุดเดียว ใช้ได้ทั้งเซิร์ฟเวอร์ (ดึงไว้ล่วงหน้าตอนเปิดหน้า) และเบราว์เซอร์ (TanStack Query)
// สิทธิ์ทั้งหมดตรวจที่ฐานข้อมูลด้วย RLS — client ไหนเรียกก็เห็นเฉพาะข้อมูลทีมของตัวเอง
import type { SupabaseClient } from "@supabase/supabase-js";
import { ERR } from "@/lib/th";
import type { Member, Participant, TeamTask, WorkProject } from "@/lib/work";
import { todayKey } from "@/lib/work";

type DB = SupabaseClient;

/** คีย์ของข้อมูลแต่ละชุดใน TanStack Query */
export const qk = {
  work: ["work"] as const,
  task: (id: string) => ["task", id] as const,
  notifications: ["notifications"] as const,
  unread: ["unread"] as const,
  daily: (teamId: string) => ["daily", teamId] as const,
  teamDay: (teamId: string) => ["teamDay", teamId] as const,
  prefs: ["prefs"] as const,
};

async function meOf(db: DB, me?: string): Promise<string> {
  if (me) return me;
  const { data } = await db.auth.getSession();
  if (!data.session) throw new Error(ERR.login);
  return data.session.user.id;
}

function fail(error: { code?: string; message: string } | null | undefined): never | void {
  if (!error) return;
  console.error("[query]", error.code, error.message);
  throw new Error(ERR.load);
}

export type Team = { id: string; name: string; daily_time: string };
export type WorkData = {
  me: string;
  teams: Team[];
  projects: WorkProject[];
  members: Member[];
  tasks: TeamTask[];
  participants: Participant[];
  names: Record<string, string>;
  colors: Record<string, string>;
  progress: Record<string, { done: number; total: number }>;
};

/** ทีม โปรเจกต์ สมาชิก และงานของทุกทีมที่ฉันอยู่ */
export async function fetchWork(db: DB, meId?: string): Promise<WorkData> {
  const me = await meOf(db, meId);
  // งานที่เสร็จแล้วแสดงย้อนหลัง 14 วันพอ
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const [teams, projects, members, tasks, items, parts] = await Promise.all([
    db.from("teams").select("id, name, daily_time").order("created_at"),
    db.from("projects").select("id, name, team_id").eq("archived", false).order("created_at"),
    db.from("team_members").select("team_id, user_id, profiles(display_name, avatar_color)").order("created_at"),
    db.from("tasks").select("*").is("deleted_at", null).or(`status.neq.done,completed_at.gte.${since}`).order("created_at").limit(800),
    db.from("checklist_items").select("task_id, done").limit(5000),
    db.from("task_participants").select("task_id, user_id, role, done").limit(5000),
  ]);
  for (const r of [teams, projects, members, tasks, items, parts]) fail(r.error);

  const rows = (members.data ?? []) as unknown as { team_id: string; user_id: string; profiles: { display_name: string; avatar_color: string } | null }[];
  const people: Member[] = rows.map((m) => ({ team_id: m.team_id, user_id: m.user_id, name: m.profiles?.display_name ?? "" }));
  const visible = new Set((projects.data ?? []).map((p) => p.id));
  const all = ((tasks.data ?? []) as TeamTask[]).filter((t) => visible.has(t.project_id));
  const participants = (parts.data ?? []) as Participant[];

  // ความคืบหน้า: แบ่งงานย่อย = งานลูก, ทุกคนทำเหมือนกัน = คนที่ติ๊กแล้ว, งานอื่น = เช็กลิสต์
  const progress: WorkData["progress"] = {};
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
    me,
    teams: (teams.data ?? []) as Team[],
    projects: (projects.data ?? []) as WorkProject[],
    members: people,
    tasks: all,
    participants,
    names: Object.fromEntries(people.map((m) => [m.user_id, m.name])),
    colors: Object.fromEntries(rows.map((m) => [m.user_id, m.profiles?.avatar_color ?? "todo"])),
    progress,
  };
}

export type TaskEvent = { id: string; actor_id: string | null; type: string; from_value: string | null; to_value: string | null; note: string | null; created_at: string };
export type Comment = { id: string; author_id: string | null; body: string; created_at: string };
export type Attachment = { path: string; name: string; size: number; url: string | null };
export type Poll = { id: string; starts_at: string; votes: string[] };
export type TaskData = {
  task: (TeamTask & { deleted_at: string | null }) | null;
  events: TaskEvent[];
  comments: Comment[];
  items: { id: string; title: string; done: boolean }[];
  polls: Poll[];
  watching: boolean;
  files: Attachment[];
};

/** ชื่อไฟล์แนบเข้ารหัส base64url อยู่หลัง "_" (ชื่อภาษาไทยใช้เป็น key ตรงๆ ไม่ได้) */
export function decodeFileName(stored: string): string {
  try {
    const encoded = stored.slice(stored.indexOf("_") + 1).replace(/-/g, "+").replace(/_/g, "/");
    return new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
  } catch {
    return stored;
  }
}

/** งานหนึ่งชิ้นพร้อมประวัติ คอมเมนต์ งานย่อย โพล และไฟล์แนบ */
export async function fetchTask(db: DB, id: string, meId?: string): Promise<TaskData> {
  const me = await meOf(db, meId);
  const found = await db.from("tasks").select("*").eq("id", id).maybeSingle();
  fail(found.error);
  if (!found.data) return { task: null, events: [], comments: [], items: [], polls: [], watching: false, files: [] };

  const [events, comments, items, polls, watch, stored] = await Promise.all([
    db.from("task_events").select("*").eq("task_id", id).order("created_at"),
    db.from("comments").select("id, author_id, body, created_at").eq("task_id", id).order("created_at"),
    db.from("checklist_items").select("id, title, done").eq("task_id", id).order("created_at"),
    db.from("poll_options").select("id, starts_at, poll_votes(user_id)").eq("task_id", id).order("starts_at"),
    db.from("watchers").select("user_id").eq("task_id", id).eq("user_id", me).maybeSingle(),
    db.storage.from("attachments").list(id, { limit: 100, sortBy: { column: "created_at", order: "asc" } }),
  ]);
  for (const r of [events, comments, items, polls]) fail(r.error);

  // ลิงก์ดาวน์โหลดใช้ได้ 1 ชั่วโมง
  const objects = (stored.data ?? []).filter((f) => f.id);
  const paths = objects.map((f) => `${id}/${f.name}`);
  const signed = paths.length ? await db.storage.from("attachments").createSignedUrls(paths, 3600) : { data: [] };

  return {
    task: found.data as TaskData["task"],
    events: (events.data ?? []) as TaskEvent[],
    comments: (comments.data ?? []) as Comment[],
    items: items.data ?? [],
    polls: ((polls.data ?? []) as unknown as { id: string; starts_at: string; poll_votes: { user_id: string }[] }[]).map((o) => ({
      id: o.id,
      starts_at: o.starts_at,
      votes: o.poll_votes.map((v) => v.user_id),
    })),
    watching: Boolean(watch.data),
    files: objects.map((f, i) => ({
      path: paths[i],
      name: decodeFileName(f.name),
      size: Number(f.metadata?.size ?? 0),
      url: signed.data?.[i]?.signedUrl ?? null,
    })),
  };
}

export type Notification = { id: string; body: string; count: number; read_at: string | null; created_at: string };

export async function fetchNotifications(db: DB, meId?: string): Promise<Notification[]> {
  const me = await meOf(db, meId);
  const { data, error } = await db
    .from("notifications")
    .select("id, body, count, read_at, created_at")
    .eq("user_id", me)
    .order("created_at", { ascending: false })
    .limit(100);
  fail(error);
  return (data ?? []) as Notification[];
}

export async function fetchUnread(db: DB, meId?: string): Promise<number> {
  const me = await meOf(db, meId);
  const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me).is("read_at", null);
  return count ?? 0;
}

export type DailyUpdate = { yesterday: string; today: string; blockers: string; away: boolean };

/** อัปเดตประจำวันของฉันวันนี้ (ถ้าส่งแล้ว) */
export async function fetchDaily(db: DB, teamId: string, meId?: string): Promise<DailyUpdate | null> {
  const me = await meOf(db, meId);
  const { data, error } = await db
    .from("daily_updates")
    .select("yesterday, today, blockers, away")
    .eq("team_id", teamId)
    .eq("user_id", me)
    .eq("date", todayKey())
    .maybeSingle();
  fail(error);
  return data;
}

export type TeamDay = {
  updates: { user_id: string; today: string; blockers: string; away: boolean }[];
  helps: { id: string; task_id: string | null; requested_by: string | null; note: string; created_at: string }[];
};

/** ภาพรวมทีมวันนี้: อัปเดตของทุกคน และคำขอช่วยที่ยังเปิดอยู่ */
export async function fetchTeamDay(db: DB, teamId: string): Promise<TeamDay> {
  const [updates, helps] = await Promise.all([
    db.from("daily_updates").select("user_id, today, blockers, away").eq("team_id", teamId).eq("date", todayKey()),
    db.from("help_requests").select("id, task_id, requested_by, note, created_at").eq("team_id", teamId).eq("resolved", false).order("created_at"),
  ]);
  fail(updates.error);
  fail(helps.error);
  return { updates: updates.data ?? [], helps: helps.data ?? [] };
}

export type Prefs = { off: string[]; quietStart: string; quietEnd: string };

export async function fetchPrefs(db: DB, meId?: string): Promise<Prefs> {
  const me = await meOf(db, meId);
  const [prefs, profile] = await Promise.all([
    db.from("notification_prefs").select("type, enabled").eq("user_id", me),
    db.from("profiles").select("quiet_start, quiet_end").eq("id", me).single(),
  ]);
  fail(prefs.error);
  fail(profile.error);
  return {
    off: (prefs.data ?? []).filter((p) => !p.enabled).map((p) => p.type),
    quietStart: profile.data?.quiet_start?.slice(0, 5) ?? "",
    quietEnd: profile.data?.quiet_end?.slice(0, 5) ?? "",
  };
}
