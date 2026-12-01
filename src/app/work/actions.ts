"use server";

// กติกาทั้งหมด (ใครตอบรับได้ สถานะไหนไปไหนได้) บังคับในฐานข้อมูล
// ที่นี่ตรวจข้อมูลด้วย schema ชุดเดียวกับฟอร์มในเบราว์เซอร์ แล้วส่งการแจ้งเตือนที่เกิดขึ้นตามหลัง
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { dispatchNotifications, isAllowedPushEndpoint, sendPush } from "@/lib/push";
import { parseForm, type FormName, type FormValues } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { parseQuickAdd } from "@/lib/tasks";
import { APP, ERR, MSG, PREF_LABELS } from "@/lib/th";
import { todayKey } from "@/lib/work";

type DbError = { code?: string; message: string };

/** ข้อความภาษาไทยจากฟังก์ชันในฐานข้อมูลแสดงได้เลย นอกนั้นแสดงข้อความกลาง */
function friendly(error: DbError): string {
  if (/[ก-๙]/.test(error.message)) return error.message;
  if (error.code === "23514") return ERR.invalid;
  if (error.code === "23505") return ERR.duplicate;
  console.error("[work]", error.code, error.message);
  return ERR.generic;
}

async function db() {
  await getCurrentUser();
  return createClient();
}

function done(error: DbError | null, message?: string): FormState {
  if (error) return { error: friendly(error) };
  after(() => dispatchNotifications().catch((e) => console.error("[push]", e)));
  return { message };
}

/** ตรวจด้วย schema ชื่อนั้น แล้วเรียกฟังก์ชันในฐานข้อมูล */
function rpc<N extends FormName>(schema: N, call: (d: FormValues<N>) => [string, Record<string, unknown>]) {
  return async (_prev: FormState, formData: FormData): Promise<FormState> => {
    const parsed = parseForm(schema, formData);
    if (!parsed.ok) return { error: parsed.error };
    const [name, args] = call(parsed.data);
    const { error } = await (await db()).rpc(name, args);
    return done(error);
  };
}

export async function createTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("createTask", formData);
  if (!parsed.ok) return { error: parsed.error };
  const form = parsed.data;
  const supabase = await db();
  const { data: projects } = await supabase.from("projects").select("id, name").eq("archived", false);
  const today = todayKey();
  const quick = parseQuickAdd(form.title, today, projects ?? []);
  if (!quick.title) return { error: ERR.needTitle };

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
  return done(error, MSG.added(quick.title));
}

export const claimTask = rpc("taskId", (d) => ["claim_task", { p_task_id: d.id }]);
export const assignTask = rpc("assign", (d) => ["assign_task", { p_task_id: d.id, p_owner_id: d.ownerId }]);
export const setStatus = rpc("status", (d) => ["set_task_status", { p_task_id: d.id, p_status: d.status }]);
export const setReviewer = rpc("reviewer", (d) => ["set_reviewer", { p_task_id: d.id, p_reviewer_id: d.reviewerId }]);
export const deleteTask = rpc("taskId", (d) => ["delete_task", { p_task_id: d.id }]);
export const restoreTask = rpc("taskId", (d) => ["restore_task", { p_task_id: d.id }]);
export const setParticipant = rpc("participant", (d) => ["set_participant", { p_task_id: d.id, p_user_id: d.userId, p_role: d.role || null }]);
export const setSharedNote = rpc("sharedNote", (d) => ["set_shared_note", { p_task_id: d.id, p_note: d.note }]);
export const requestCoordinator = rpc("taskId", (d) => ["request_coordinator", { p_task_id: d.id }]);
export const toggleMyPart = rpc("taskId", (d) => ["toggle_my_part", { p_task_id: d.id }]);
export const nudge = rpc("nudge", (d) => ["nudge", { p_task_id: d.id, p_message: d.message }]);
export const askHelp = rpc("askHelp", (d) => ["ask_help", { p_task_id: d.id, p_note: d.note, p_target: d.targetId }]);
export const offerHelp = rpc("helpRequest", (d) => ["offer_help", { p_request_id: d.id }]);
export const resolveHelp = rpc("helpRequest", (d) => ["resolve_help", { p_request_id: d.id }]);

/** รับงาน / ขอเลื่อน / ปฏิเสธ — แต่ละแบบมี schema ของตัวเอง */
export async function respondTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const kind = formData.get("action");
  const parsed = kind === "postpone" ? parseForm("postpone", formData) : kind === "reject" ? parseForm("reject", formData) : parseForm("accept", formData);
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data as { id: string; action: string; reason?: string; date?: string };
  const { error } = await (await db()).rpc("respond_task", { p_task_id: d.id, p_action: d.action, p_reason: d.reason ?? null, p_date: d.date ?? null });
  return done(error);
}

export async function answerPostpone(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = formData.get("accept") === "true" ? parseForm("acceptDate", formData) : parseForm("counter", formData);
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data as { id: string; accept: string; date?: string };
  const { error } = await (await db()).rpc("answer_postpone", { p_task_id: d.id, p_accept: d.accept === "true", p_date: d.date ?? null });
  return done(error);
}

export async function reviewTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = formData.get("approve") === "true" ? parseForm("approve", formData) : parseForm("changes", formData);
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data as { id: string; approve: string; note?: string };
  const { error } = await (await db()).rpc("review_task", { p_task_id: d.id, p_approve: d.approve === "true", p_note: d.note ?? null });
  return done(error);
}

/** แก้งาน: ส่งเฉพาะช่องที่ผู้ใช้แก้ (เทียบกับค่าตอนเปิดฟอร์ม) — สองคนแก้คนละช่องพร้อมกันไม่ทับกัน */
export async function updateTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("updateTask", formData);
  if (!parsed.ok) return { error: parsed.error };
  const { id: taskId, labels, priority, ...rest } = parsed.data;
  const tags = [...new Set(labels.split(",").map((l) => l.trim()).filter(Boolean))];
  if (tags.length > 10) return { error: ERR.tooManyLabels };

  const now = (k: string) => (k === "is_blocked" ? String(["true", "on"].includes(String(formData.get(k)))) : String(formData.get(k) ?? "").trim());
  const values: Record<string, unknown> = { ...rest, priority: Number(priority), labels: tags };
  const patch = Object.fromEntries(Object.entries(values).filter(([k]) => !formData.has(`orig_${k}`) || String(formData.get(`orig_${k}`)) !== now(k)));
  if (!Object.keys(patch).length) return { message: MSG.noChange };

  const { error, count } = await (await db()).from("tasks").update(patch, { count: "exact" }).eq("id", taskId);
  if (!error && count === 0) return { error: ERR.notFound };
  return done(error, MSG.saved);
}

export async function addItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("addItem", formData);
  if (!parsed.ok) return { error: parsed.error };
  const { error } = await (await db()).from("checklist_items").insert({ task_id: parsed.data.id, title: parsed.data.title });
  return done(error);
}

export async function toggleItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("toggleItem", formData);
  if (!parsed.ok) return { error: parsed.error };
  const { error } = await (await db()).from("checklist_items").update({ done: parsed.data.done }).eq("id", parsed.data.itemId);
  return done(error);
}

export async function removeItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("removeItem", formData);
  if (!parsed.ok) return { error: parsed.error };
  const { error } = await (await db()).from("checklist_items").delete().eq("id", parsed.data.itemId);
  return done(error);
}

/** คอมเมนต์: "@ชื่อ" ของคนในทีมกลายเป็นการพูดถึง */
export async function addComment(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("comment", formData);
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: people } = await supabase.from("profiles").select("id, display_name");
  const mentions = (people ?? []).filter((p) => p.id !== user.id && parsed.data.body.includes(`@${p.display_name}`)).map((p) => p.id);
  const { error } = await supabase.from("comments").insert({ task_id: parsed.data.id, author_id: user.id, body: parsed.data.body, mentions });
  return done(error);
}

export async function toggleWatch(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("watch", formData);
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { error } = parsed.data.watching
    ? await supabase.from("watchers").delete().eq("task_id", parsed.data.id).eq("user_id", user.id)
    : await supabase.from("watchers").insert({ task_id: parsed.data.id, user_id: user.id });
  return done(error);
}

export async function addPollOption(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("pollOption", formData);
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  // เวลาที่เลือกเป็นเวลาไทย เก็บเป็น UTC
  const { error } = await (await createClient())
    .from("poll_options")
    .insert({ task_id: parsed.data.id, starts_at: `${parsed.data.startsAt}:00+07:00`, created_by: user.id });
  return done(error);
}

export async function toggleVote(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("vote", formData);
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { error } = parsed.data.voted
    ? await supabase.from("poll_votes").delete().eq("option_id", parsed.data.optionId).eq("user_id", user.id)
    : await supabase.from("poll_votes").insert({ option_id: parsed.data.optionId, user_id: user.id });
  return done(error);
}

export async function submitDaily(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("daily", formData);
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data;
  const user = await getCurrentUser();
  const client = await db();
  const { error } = await client.rpc("submit_daily", {
    p_team_id: d.teamId,
    p_yesterday: d.away ? "" : d.yesterday,
    p_today: d.away ? "" : d.today,
    p_blockers: d.away ? "" : d.blockers,
    p_away: d.away,
  });
  // ส่งแล้ว = การเตือนให้อัปเดตไม่ต้องค้างบนกระดิ่งอีก + ส่งอัปเดตไปที่งานที่แท็กไว้
  if (!error) {
    await client.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).eq("type", "daily_reminder").is("read_at", null);
    if (!d.away && d.taggedTodoIds.length > 0) {
      const parts: string[] = [];
      if (d.today) parts.push(`วันนี้: ${d.today}`);
      if (d.yesterday) parts.push(`เมื่อวาน: ${d.yesterday}`);
      if (d.blockers) parts.push(`ติดขัด: ${d.blockers}`);
      const summary = parts.length ? `อัปเดตประจำวัน\n${parts.join("\n")}` : "อัปเดตประจำวัน";
      const body = summary.slice(0, 2000);
      const results = await Promise.all(
        d.taggedTodoIds.map((taskId) =>
          client.from("comments").insert({ task_id: taskId, author_id: user.id, body }),
        ),
      );
      for (const r of results) {
        if (r.error) console.error("[submitDaily:comment]", r.error.code, r.error.message);
      }
    }
    revalidatePath("/members");
  }
  return done(error, d.away ? MSG.dailyAway : MSG.dailySent);
}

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
  const parsed = z.object({ endpoint: z.url().max(1000), p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }).safeParse(sub);
  if (!parsed.success || !isAllowedPushEndpoint(parsed.data.endpoint)) return { error: ERR.badDevice };
  const user = await getCurrentUser();
  const supabase = await createClient();
  const rpc = await supabase.rpc("upsert_push_subscription", {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.p256dh,
    p_auth: parsed.data.auth,
  });
  if (!rpc.error) return { message: MSG.pushOn };
  // Fallback หากยังไม่ได้รัน SQL upsert_push_subscription
  if (rpc.error.code === "PGRST202") {
    await supabase.from("push_subscriptions").delete().eq("endpoint", parsed.data.endpoint);
    const { error } = await supabase.from("push_subscriptions").insert({ user_id: user.id, ...parsed.data });
    return error ? { error: friendly(error) } : { message: MSG.pushOn };
  }
  return { error: friendly(rpc.error) };
}

export async function sendTestPush(): Promise<FormState> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", user.id);
  if (!data?.length) return { error: ERR.noDevice };
  const result = await sendPush(data, { body: APP.pushTest, url: "/settings" });
  if (result.expired.length) await supabase.from("push_subscriptions").delete().in("endpoint", result.expired);
  return result.sent ? { message: MSG.pushTestSent } : { error: ERR.pushFailed };
}

export async function savePrefs(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseForm("prefs", formData);
  if (!parsed.ok) return { error: parsed.error };
  const user = await getCurrentUser();
  const supabase = await createClient();
  const on = (type: string) => ["true", "on"].includes(String(formData.get(`pref_${type}`)));
  const rows = Object.keys(PREF_LABELS).map((type) => ({ user_id: user.id, type, enabled: on(type) }));
  const [prefs, profile] = await Promise.all([
    supabase.from("notification_prefs").upsert(rows),
    supabase.from("profiles").update({ quiet_start: parsed.data.quietStart, quiet_end: parsed.data.quietEnd }).eq("id", user.id),
  ]);
  return done(prefs.error ?? profile.error, MSG.saved);
}
