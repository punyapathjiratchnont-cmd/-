// ฟังก์ชันดึงข้อมูลชุดเดียว ใช้ได้ทั้งเซิร์ฟเวอร์ (ดึงไว้ล่วงหน้าตอนเปิดหน้า) และเบราว์เซอร์ (TanStack Query)
// สิทธิ์ทั้งหมดตรวจที่ฐานข้อมูลด้วย RLS — client ไหนเรียกก็เห็นเฉพาะข้อมูลทีมของตัวเอง
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarData, Checkpoint, Goal, MonthTopic } from "@/lib/calendar";
import { ERR } from "@/lib/th";
import type { Todo, TodoData, TodoMember } from "@/lib/todo";
import { FILE_BUCKET } from "@/lib/todo-files";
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
  calendar: ["calendar"] as const,
  todos: ["todos"] as const,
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
    db.from("projects").select("*").eq("archived", false).order("created_at"),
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
    db.storage.from(FILE_BUCKET).list(id, { limit: 100, sortBy: { column: "created_at", order: "asc" } }),
  ]);
  for (const r of [events, comments, items, polls]) fail(r.error);

  // ลิงก์ดาวน์โหลดใช้ได้ 1 ชั่วโมง
  const objects = (stored.data ?? []).filter((f) => f.id);
  const paths = objects.map((f) => `${id}/${f.name}`);
  const signed = paths.length ? await db.storage.from(FILE_BUCKET).createSignedUrls(paths, 3600) : { data: [] };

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
  updates: { user_id: string; yesterday: string; today: string; blockers: string; away: boolean }[];
  helps: { id: string; task_id: string | null; requested_by: string | null; note: string; created_at: string }[];
};

/** ภาพรวมทีมวันนี้: อัปเดตของทุกคน และคำขอช่วยที่ยังเปิดอยู่ */
export async function fetchTeamDay(db: DB, teamId: string): Promise<TeamDay> {
  const [updates, helps] = await Promise.all([
    db.from("daily_updates").select("user_id, yesterday, today, blockers, away").eq("team_id", teamId).eq("date", todayKey()),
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

/** เป้าหมายและเช็คพอยต์ของทีมแรกที่ฉันอยู่ — ready=false คือยังไม่ได้รัน SQL ปฏิทิน */
export async function fetchCalendar(db: DB): Promise<CalendarData> {
  const team = await db.from("teams").select("id").order("created_at").limit(1).maybeSingle();
  fail(team.error);
  const teamId = (team.data?.id as string | undefined) ?? null;
  const empty = { teamId, goals: [], points: [], topics: null };
  if (!teamId) return { ready: true, ...empty };

  const goals = await db.from("team_goals").select("id, name, color").eq("team_id", teamId).order("created_at");
  if (goals.error?.code === "PGRST205") return { ready: false, ...empty };
  fail(goals.error);
  const points = await db
    .from("checkpoints")
    .select("id, goal_id, title, due_date, done_at, team_goals!inner(team_id)")
    .eq("team_goals.team_id", teamId)
    .order("due_date")
    .order("created_at")
    .limit(1000);
  fail(points.error);
  const topics = await db.from("month_topics").select("id, month, title, profiles(display_name)").eq("team_id", teamId).order("created_at").limit(1000);
  if (topics.error && topics.error.code !== "PGRST205") fail(topics.error);
  return {
    ready: true,
    teamId,
    goals: (goals.data ?? []) as Goal[],
    points: (points.data ?? []) as Checkpoint[],
    topics: topics.error ? null : ((topics.data ?? []) as unknown as MonthTopic[]),
  };
}

// ในเบราว์เซอร์จำลิงก์รูปไว้ ไม่ให้รูปกะพริบทุกครั้งที่ดึงข้อมูลใหม่ (ห้ามจำฝั่งเซิร์ฟเวอร์ เพราะใช้ร่วมกันทุกคน)
const photoCache = new Map<string, { url: string; until: number }>();

/** เติมรูปบัตรและสีบัตรให้สมาชิก — ดึงไม่ได้ก็แสดงเป็นตัวอักษรแทน */
async function withPhotos(db: DB, members: TodoMember[]): Promise<TodoMember[]> {
  const { data } = await db.from("profile_details").select("user_id, photo_path, card_color").in("user_id", members.map((m) => m.id));
  const details = new Map((data ?? []).map((d) => [d.user_id as string, d as { photo_path: string | null; card_color: string | null }]));
  const browser = typeof window !== "undefined";
  return Promise.all(
    members.map(async (m) => {
      const d = details.get(m.id);
      let photoUrl: string | undefined;
      if (d?.photo_path) {
        const cached = browser ? photoCache.get(d.photo_path) : undefined;
        if (cached && cached.until > Date.now()) photoUrl = cached.url;
        else {
          photoUrl = (await db.storage.from("id-photos").createSignedUrl(d.photo_path, 3600)).data?.signedUrl;
          if (browser && photoUrl) photoCache.set(d.photo_path, { url: photoUrl, until: Date.now() + 50 * 60 * 1000 });
        }
      }
      return { ...m, photoUrl, color: d?.card_color ?? undefined };
    }),
  );
}

/**
 * งานของทีมแรกที่ฉันอยู่ ในรูปแบบสรุป (หน้าสถิติ ภาพรวมทีม) — อ่านจากตาราง tasks ตัวเดียวกับหน้า To-do
 * ready=false คือยังไม่ได้รัน SQL รวมระบบงาน
 */
export async function fetchTodos(db: DB, meId?: string): Promise<TodoData> {
  const me = await meOf(db, meId);
  const team = await db.from("teams").select("id").order("created_at").limit(1).maybeSingle();
  fail(team.error);
  const teamId = (team.data?.id as string | undefined) ?? null;
  const empty = { me, teamId, members: [], todos: [] };
  if (!teamId) return { ready: true, ...empty };

  const projects = await db.from("projects").select("id, name, is_inbox").eq("team_id", teamId);
  if (projects.error?.code === "42703" || projects.error?.code === "PGRST204") return { ready: false, ...empty };
  fail(projects.error);
  const projectName = new Map((projects.data ?? []).map((p) => [p.id as string, p.is_inbox ? null : (p.name as string)]));
  const [tasks, members] = await Promise.all([
    db
      .from("tasks")
      .select("id, title, project_id, description, due_date, deadline, priority, labels, status, owner_id, assigned_by, completed_at, created_by, created_at, checklist_items(id, title, done, created_at), task_participants(user_id), comments(id)")
      .in("project_id", [...projectName.keys()])
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .order("created_at", { referencedTable: "checklist_items" })
      .limit(500),
    db.from("team_members").select("user_id, profiles(display_name)").eq("team_id", teamId).order("created_at"),
  ]);
  fail(tasks.error);
  fail(members.error);

  type Row = {
    id: string;
    title: string;
    project_id: string;
    description: string;
    due_date: string | null;
    deadline: string | null;
    priority: number;
    labels: string[];
    status: string;
    owner_id: string | null;
    assigned_by: string | null;
    completed_at: string | null;
    created_by: string | null;
    created_at: string;
    checklist_items: { id: string; title: string; done: boolean; created_at: string }[];
    task_participants: { user_id: string }[];
    comments: { id: string }[];
  };
  type MemberRow = { user_id: string; profiles: { display_name: string } | null };
  return {
    ready: true,
    me,
    teamId,
    members: await withPhotos(db, ((members.data ?? []) as unknown as MemberRow[]).map((m) => ({ id: m.user_id, name: m.profiles?.display_name ?? "?" }))),
    todos: ((tasks.data ?? []) as unknown as Row[]).map((t) => {
      const helpers = t.task_participants.map((p) => p.user_id).filter((u) => u !== t.owner_id);
      const assignees = t.owner_id ? [t.owner_id, ...helpers] : helpers;
      return {
        id: t.id,
        title: t.title,
        tag: projectName.get(t.project_id) ?? null,
        details: t.description,
        due_date: t.due_date,
        deadline: t.deadline,
        priority: t.priority,
        labels: t.labels,
        done_at: t.status === "done" ? (t.completed_at ?? t.created_at) : null,
        items: t.checklist_items.map((i) => ({ id: i.id, title: i.title, done_at: i.done ? i.created_at : null })),
        assignees,
        givenBy: Object.fromEntries(assignees.map((u) => [u, u === t.owner_id ? (t.assigned_by ?? u) : u])),
        central: t.status === "pool",
        created_by: t.created_by,
        commentCount: t.comments.length,
        status: t.status as Todo["status"],
        project_id: t.project_id,
      };
    }),
  };
}

