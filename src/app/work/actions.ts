"use server";

// กติกาทั้งหมด (ใครตอบรับได้ สถานะไหนไปไหนได้) บังคับในฐานข้อมูล
// ที่นี่ตรวจรูปแบบข้อมูลด้วย Zod แล้วส่งต่อ จากนั้นส่งการแจ้งเตือนที่เกิดขึ้นตามหลัง
import { refresh } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { PREF_TYPES } from "@/lib/notify-types";
import { dispatchNotifications, sendPush } from "@/lib/push";
import { createClient } from "@/lib/supabase/server";
import { parseQuickAdd } from "@/lib/tasks";
import { flag, id, optDate, optId, optTime, readForm, str } from "@/lib/validate";
import { changesSchema, counterSchema, postponeSchema, rejectSchema } from "@/lib/schemas";
import { MSG } from "@/lib/th";
import { todayKey } from "@/lib/work";

type DbError = { code?: string; message: string };

/** ข้อความภาษาไทยจากฟังก์ชันในฐานข้อมูลแสดงได้เลย นอกนั้นแสดงข้อความกลาง */
function friendly(error: DbError): string {
  if (/[ก-๙]/.test(error.message)) return error.message;
  if (error.code === "23514") return "ข้อมูลไม่ถูกต้อง";
  if (error.code === "23505") return "มีรายการนี้อยู่แล้ว";
  console.error("[work]", error.code, error.message);
  return "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง";
}

async function db() {
  await getCurrentUser();
  return createClient();
}

function done(error: DbError | null, message?: string): FormState {
  if (error) return { error: friendly(error) };
  refresh();
  after(() => dispatchNotifications().catch((e) => console.error("[push]", e)));
  return { message };
}

/** เรียกฟังก์ชันในฐานข้อมูลด้วยข้อมูลจากฟอร์มที่ผ่านการตรวจแล้ว */
function action<S extends z.ZodRawShape>(shape: S, call: (data: z.output<z.ZodObject<S>>) => [string, Record<string, unknown>]) {
  return async (_prev: FormState, formData: FormData): Promise<FormState> => {
    const parsed = readForm(formData, shape);
    if (!parsed.ok) return { error: parsed.error };
    const [name, args] = call(parsed.data);
    const { error } = await (await db()).rpc(name, args);
    return done(error);
  };
}

const TYPES = ["single", "split", "together", "checklist"] as const;

export async function createTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, {
    title: z.string().min(1, { error: "พิมพ์ชื่องานก่อน" }).max(300),
    projectId: optId,
    ownerId: optId,
    parentId: optId,
    type: z.enum(TYPES).optional().default("single"),
  });
  if (!parsed.ok) return { error: parsed.error };
  const form = parsed.data;
  const supabase = await db();
  const { data: projects } = await supabase.from("projects").select("id, name").eq("archived", false);
  const today = todayKey();
  const quick = parseQuickAdd(form.title, today, projects ?? []);
  if (!quick.title) return { error: "พิมพ์ชื่องานก่อน" };

  const { error } = await supabase.rpc("create_task", {
    p_project_id: quick.project ?? form.projectId,
    p_title: quick.title,
    // ค่าเริ่มต้นตามคู่มือ: ผู้รับ = ฉัน (ฟอร์มส่งมา), กำหนดส่ง = วันนี้, ความสำคัญ = ปกติ
    p_owner_id: form.ownerId,
    p_due_date: quick.due ?? today,
    p_due_time: quick.time,
    p_priority: quick.priority && quick.priority < 4 ? 1 : 4,
    p_repeat: quick.repeat,
    p_type: form.type,
    p_parent_id: form.parentId,
  });
  return done(error, `เพิ่ม "${quick.title}" แล้ว`);
}

export const claimTask = action({ id }, (d) => ["claim_task", { p_task_id: d.id }]);
export const assignTask = action({ id, ownerId: optId }, (d) => ["assign_task", { p_task_id: d.id, p_owner_id: d.ownerId }]);
/** ฟอร์มขอเลื่อน/ปฏิเสธ ตรวจด้วย schema เดียวกับกล่องโต้ตอบในเบราว์เซอร์ */
export async function respondTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const base = readForm(formData, { id, action: z.enum(["accept", "reject", "postpone"]) });
  if (!base.ok) return { error: base.error };
  const raw = Object.fromEntries(formData);
  let extra: { p_reason: string | null; p_date: string | null } = { p_reason: null, p_date: null };
  if (base.data.action === "postpone") {
    const v = postponeSchema.safeParse(raw);
    if (!v.success) return { error: v.error.issues[0].message };
    extra = { p_reason: v.data.reason, p_date: v.data.date };
  } else if (base.data.action === "reject") {
    const v = rejectSchema.safeParse(raw);
    if (!v.success) return { error: v.error.issues[0].message };
    extra = { p_reason: v.data.reason, p_date: null };
  }
  const { error } = await (await db()).rpc("respond_task", { p_task_id: base.data.id, p_action: base.data.action, ...extra });
  return done(error);
}

export async function answerPostpone(_prev: FormState, formData: FormData): Promise<FormState> {
  const base = readForm(formData, { id, accept: flag });
  if (!base.ok) return { error: base.error };
  let date: string | null = null;
  if (!base.data.accept) {
    const v = counterSchema.safeParse(Object.fromEntries(formData));
    if (!v.success) return { error: v.error.issues[0].message };
    date = v.data.date;
  }
  const { error } = await (await db()).rpc("answer_postpone", { p_task_id: base.data.id, p_accept: base.data.accept, p_date: date });
  return done(error);
}
export const setStatus = action({ id, status: z.enum(["todo", "doing", "review", "done"]) }, (d) => [
  "set_task_status",
  { p_task_id: d.id, p_status: d.status },
]);
export const setReviewer = action({ id, reviewerId: optId }, (d) => ["set_reviewer", { p_task_id: d.id, p_reviewer_id: d.reviewerId }]);
export async function reviewTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const base = readForm(formData, { id, approve: flag });
  if (!base.ok) return { error: base.error };
  let note: string | null = null;
  if (!base.data.approve) {
    const v = changesSchema.safeParse(Object.fromEntries(formData));
    if (!v.success) return { error: v.error.issues[0].message };
    note = v.data.note;
  }
  const { error } = await (await db()).rpc("review_task", { p_task_id: base.data.id, p_approve: base.data.approve, p_note: note });
  return done(error);
}
export const deleteTask = action({ id }, (d) => ["delete_task", { p_task_id: d.id }]);
export const restoreTask = action({ id }, (d) => ["restore_task", { p_task_id: d.id }]);
export const setParticipant = action(
  { id, userId: id, role: z.enum(["member", "helper", ""]) },
  (d) => ["set_participant", { p_task_id: d.id, p_user_id: d.userId, p_role: d.role || null }],
);
export const toggleMyPart = action({ id }, (d) => ["toggle_my_part", { p_task_id: d.id }]);
export const nudge = action({ id, message: z.string().min(1, { error: "เลือกข้อความก่อน" }).max(200) }, (d) => [
  "nudge",
  { p_task_id: d.id, p_message: d.message },
]);
export const askHelp = action({ id, note: z.string().min(1, { error: "บอกสั้นๆ ว่าต้องการให้ช่วยอะไร" }).max(1000), targetId: optId }, (d) => [
  "ask_help",
  { p_task_id: d.id, p_note: d.note, p_target: d.targetId },
]);
export const offerHelp = action({ id }, (d) => ["offer_help", { p_request_id: d.id }]);
export const resolveHelp = action({ id }, (d) => ["resolve_help", { p_request_id: d.id }]);

export async function updateTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, {
    id,
    title: z.string().min(1, { error: "ใส่ชื่องาน" }).max(200),
    description: str(5000),
    due_date: optDate,
    due_time: optTime,
    deadline: optDate,
    priority: z.enum(["1", "4"]).optional().default("4"),
    repeat: z.enum(["", "daily", "weekdays", "weekly", "monthly", "yearly"]).optional().transform((v) => v || null),
    labels: str(400),
    is_blocked: flag,
  });
  if (!parsed.ok) return { error: parsed.error };
  const { id: taskId, labels, priority, ...rest } = parsed.data;
  const tags = [...new Set(labels.split(",").map((l) => l.trim()).filter(Boolean))];
  if (tags.length > 10) return { error: "ป้ายกำกับไม่เกิน 10 อัน" };
  // ส่งเฉพาะช่องที่ผู้ใช้แก้ (เทียบกับค่าตอนเปิดฟอร์ม) — สองคนแก้คนละช่องพร้อมกันไม่ทับกัน
  const now: Record<string, string> = Object.fromEntries(
    ["title", "description", "due_date", "due_time", "deadline", "priority", "repeat", "labels"].map((k) => [k, String(formData.get(k) ?? "").trim()]),
  );
  now.is_blocked = formData.get("is_blocked") === "on" ? "on" : "";
  const values: Record<string, unknown> = { ...rest, priority: Number(priority), labels: tags };
  const patch = Object.fromEntries(
    Object.entries(values).filter(([k]) => !formData.has(`orig_${k}`) || String(formData.get(`orig_${k}`)) !== now[k]),
  );
  if (!Object.keys(patch).length) return { message: MSG.noChange };
  const { error, count } = await (await db()).from("tasks").update(patch, { count: "exact" }).eq("id", taskId);
  if (!error && count === 0) return { error: "ไม่พบงาน อาจถูกลบไปแล้ว" };
  return done(error, "บันทึกแล้ว");
}

export async function addItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, { id, title: z.string().min(1).max(200) });
  if (!parsed.ok) return { error: parsed.error };
  const { error } = await (await db()).from("checklist_items").insert({ task_id: parsed.data.id, title: parsed.data.title });
  return done(error);
}

export async function toggleItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, { itemId: id, done: flag });
  if (!parsed.ok) return { error: parsed.error };
  const { error } = await (await db()).from("checklist_items").update({ done: parsed.data.done }).eq("id", parsed.data.itemId);
  return done(error);
}

export async function removeItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, { itemId: id });
  if (!parsed.ok) return { error: parsed.error };
  const { error } = await (await db()).from("checklist_items").delete().eq("id", parsed.data.itemId);
  return done(error);
}

/** คอมเมนต์: "@ชื่อ" ของคนในทีมกลายเป็นการพูดถึง */
export async function addComment(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, { id, body: z.string().min(1, { error: "พิมพ์ข้อความก่อน" }).max(2000) });
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: people } = await supabase.from("profiles").select("id, display_name");
  const mentions = (people ?? [])
    .filter((p) => p.id !== user.id && parsed.data.body.includes(`@${p.display_name}`))
    .map((p) => p.id);
  const { error } = await supabase
    .from("comments")
    .insert({ task_id: parsed.data.id, author_id: user.id, body: parsed.data.body, mentions });
  return done(error);
}

export async function toggleWatch(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, { id, watching: flag });
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { error } = parsed.data.watching
    ? await supabase.from("watchers").delete().eq("task_id", parsed.data.id).eq("user_id", user.id)
    : await supabase.from("watchers").insert({ task_id: parsed.data.id, user_id: user.id });
  return done(error);
}

export async function addPollOption(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, { id, startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, { error: "เลือกวันเวลา" }) });
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const { error } = await (await createClient())
    .from("poll_options")
    // เวลาที่เลือกเป็นเวลาไทย เก็บเป็น UTC
    .insert({ task_id: parsed.data.id, starts_at: `${parsed.data.startsAt}:00+07:00`, created_by: user.id });
  return done(error);
}

export async function toggleVote(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, { optionId: id, voted: flag });
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { error } = parsed.data.voted
    ? await supabase.from("poll_votes").delete().eq("option_id", parsed.data.optionId).eq("user_id", user.id)
    : await supabase.from("poll_votes").insert({ option_id: parsed.data.optionId, user_id: user.id });
  return done(error);
}

// ---------- อัปเดตประจำวัน ----------
export async function submitDaily(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, { teamId: id, yesterday: str(2000), today: str(2000), blockers: str(1000), away: flag });
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data;
  const { error } = await (await db()).rpc("submit_daily", {
    p_team_id: d.teamId,
    p_yesterday: d.away ? "" : d.yesterday,
    p_today: d.away ? "" : d.today,
    p_blockers: d.away ? "" : d.blockers,
    p_away: d.away,
  });
  return done(error, d.away ? "บันทึกว่าวันนี้ไม่อยู่แล้ว" : "ส่งอัปเดตแล้ว ขอบคุณ");
}

// ---------- การแจ้งเตือน ----------
export async function markAllRead(): Promise<FormState> {
  const user = await getCurrentUser();
  const { error } = await (await createClient())
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);
  return done(error);
}

export async function savePushSubscription(sub: { endpoint: string; p256dh: string; auth: string }): Promise<FormState> {
  const parsed = z
    .object({ endpoint: z.url().max(1000), p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) })
    .safeParse(sub);
  if (!parsed.success) return { error: "ข้อมูลอุปกรณ์ไม่ถูกต้อง" };
  const user = await getCurrentUser();
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", parsed.data.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({ user_id: user.id, ...parsed.data });
  return error ? { error: friendly(error) } : { message: "เปิดการแจ้งเตือนในเครื่องนี้แล้ว" };
}

export async function sendTestPush(): Promise<FormState> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", user.id);
  if (!data?.length) return { error: "เครื่องนี้ยังไม่ได้เปิดการแจ้งเตือน" };
  const result = await sendPush(data, { body: "ทดสอบ: เครื่องนี้รับการแจ้งเตือนได้แล้ว", url: "/settings" });
  if (result.expired.length) await supabase.from("push_subscriptions").delete().in("endpoint", result.expired);
  return result.sent ? { message: "ส่งแล้ว ดูการแจ้งเตือนในเครื่องได้เลย" } : { error: "ส่งไม่สำเร็จ ลองปิดแล้วเปิดการแจ้งเตือนใหม่" };
}

export async function savePrefs(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = readForm(formData, { quietStart: optTime, quietEnd: optTime });
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const supabase = await createClient();
  const rows = PREF_TYPES.map((type) => ({ user_id: user.id, type, enabled: formData.get(`pref_${type}`) === "on" }));
  const [prefs, profile] = await Promise.all([
    supabase.from("notification_prefs").upsert(rows),
    supabase.from("profiles").update({ quiet_start: parsed.data.quietStart, quiet_end: parsed.data.quietEnd }).eq("id", user.id),
  ]);
  return done(prefs.error ?? profile.error, "บันทึกแล้ว");
}

