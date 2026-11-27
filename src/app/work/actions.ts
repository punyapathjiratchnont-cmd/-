"use server";

// กติกาทั้งหมด (ใครตอบรับได้ สถานะไหนไปไหนได้) บังคับในฐานข้อมูล ที่นี่แค่ส่งต่อและแปลข้อความ
import { refresh } from "next/cache";
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseQuickAdd } from "@/lib/tasks";
import { todayKey } from "@/lib/work";

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
const optional = (formData: FormData, key: string) => text(formData, key) || null;

type DbError = { code?: string; message: string };

/** ข้อความภาษาไทยจากฟังก์ชันในฐานข้อมูลแสดงได้เลย นอกนั้นแสดงข้อความกลาง */
function friendly(error: DbError): string {
  if (/[ก-๙]/.test(error.message)) return error.message;
  console.error("[work]", error.code, error.message);
  return "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง";
}

async function db() {
  await getCurrentUser();
  return createClient();
}

async function rpc(name: string, args: Record<string, unknown>): Promise<FormState> {
  const { error } = await (await db()).rpc(name, args);
  if (error) return { error: friendly(error) };
  refresh();
  return {};
}

export async function createTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await db();
  const { data: projects } = await supabase.from("projects").select("id, name").eq("archived", false);
  const today = todayKey();
  const parsed = parseQuickAdd(text(formData, "title"), today, projects ?? []);
  if (!parsed.title) return { error: "พิมพ์ชื่องานก่อน" };

  const { error } = await supabase.rpc("create_task", {
    p_project_id: parsed.project ?? text(formData, "projectId"),
    p_title: parsed.title,
    // ค่าเริ่มต้นตามคู่มือ: ผู้รับ = ฉัน (ฟอร์มส่งมา), กำหนดส่ง = วันนี้, ความสำคัญ = ปกติ
    p_owner_id: optional(formData, "ownerId"),
    p_due_date: parsed.due ?? today,
    p_due_time: parsed.time,
    p_priority: parsed.priority && parsed.priority < 4 ? 1 : 4,
    p_repeat: parsed.repeat,
  });
  if (error) return { error: friendly(error) };
  refresh();
  return { message: `เพิ่ม "${parsed.title}" แล้ว` };
}

export async function claimTask(_prev: FormState, formData: FormData) {
  return rpc("claim_task", { p_task_id: text(formData, "id") });
}

export async function assignTask(_prev: FormState, formData: FormData) {
  return rpc("assign_task", { p_task_id: text(formData, "id"), p_owner_id: optional(formData, "ownerId") });
}

export async function respondTask(_prev: FormState, formData: FormData) {
  return rpc("respond_task", {
    p_task_id: text(formData, "id"),
    p_action: text(formData, "action"),
    p_reason: optional(formData, "reason"),
    p_date: optional(formData, "date"),
  });
}

export async function answerPostpone(_prev: FormState, formData: FormData) {
  return rpc("answer_postpone", {
    p_task_id: text(formData, "id"),
    p_accept: text(formData, "accept") === "true",
    p_date: optional(formData, "date"),
  });
}

export async function setStatus(_prev: FormState, formData: FormData) {
  return rpc("set_task_status", { p_task_id: text(formData, "id"), p_status: text(formData, "status") });
}

export async function setReviewer(_prev: FormState, formData: FormData) {
  return rpc("set_reviewer", { p_task_id: text(formData, "id"), p_reviewer_id: optional(formData, "reviewerId") });
}

export async function reviewTask(_prev: FormState, formData: FormData) {
  return rpc("review_task", {
    p_task_id: text(formData, "id"),
    p_approve: text(formData, "approve") === "true",
    p_note: optional(formData, "note"),
  });
}

export async function addItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error } = await (await db())
    .from("checklist_items")
    .insert({ task_id: text(formData, "id"), title: text(formData, "title") });
  if (error) return { error: friendly(error) };
  refresh();
  return {};
}

export async function toggleItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error } = await (await db())
    .from("checklist_items")
    .update({ done: text(formData, "done") === "true" })
    .eq("id", text(formData, "itemId"));
  if (error) return { error: friendly(error) };
  refresh();
  return {};
}

export async function removeItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const { error } = await (await db()).from("checklist_items").delete().eq("id", text(formData, "itemId"));
  if (error) return { error: friendly(error) };
  refresh();
  return {};
}

export async function updateTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const labels = text(formData, "labels").split(",").map((l) => l.trim()).filter(Boolean);
  const { error, count } = await (await db())
    .from("tasks")
    .update(
      {
        title: text(formData, "title"),
        description: text(formData, "description"),
        due_date: optional(formData, "due_date"),
        due_time: optional(formData, "due_time"),
        deadline: optional(formData, "deadline"),
        priority: Number(text(formData, "priority")) || 4,
        repeat: optional(formData, "repeat"),
        labels: [...new Set(labels)],
        is_blocked: formData.get("is_blocked") === "on",
      },
      { count: "exact" },
    )
    .eq("id", text(formData, "id"));
  if (error) {
    return { error: error.code === "23514" ? "ข้อมูลไม่ถูกต้อง (ชื่อ 1–200 ตัวอักษร ป้ายไม่เกิน 10)" : friendly(error) };
  }
  if (count === 0) return { error: "ไม่พบงาน อาจถูกลบไปแล้ว" };
  refresh();
  return { message: "บันทึกแล้ว" };
}

export async function addComment(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("comments")
    .insert({ task_id: text(formData, "id"), author_id: user.id, body: text(formData, "body") });
  if (error) return { error: friendly(error) };
  refresh();
  return {};
}

export async function deleteTask(_prev: FormState, formData: FormData) {
  return rpc("delete_task", { p_task_id: text(formData, "id") });
}

export async function restoreTask(_prev: FormState, formData: FormData) {
  return rpc("restore_task", { p_task_id: text(formData, "id") });
}
