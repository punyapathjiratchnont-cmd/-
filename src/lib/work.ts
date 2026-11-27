// ชนิดข้อมูลและข้อความของงานทีม (ใช้ได้ทั้งฝั่ง server และ client)
import type { Priority, Repeat } from "@/lib/tasks";

export type Status = "pool" | "pending" | "todo" | "doing" | "review" | "done";

export type TeamTask = {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: Status;
  owner_id: string | null;
  assigned_by: string | null;
  created_by: string | null;
  due_date: string | null;
  due_time: string | null;
  deadline: string | null;
  proposed_due_date: string | null;
  priority: Priority;
  labels: string[];
  repeat: Repeat | null;
  is_blocked: boolean;
};

export type WorkProject = { id: string; name: string; team_id: string };
export type Member = { team_id: string; user_id: string; name: string };

export const STATUS_LABEL: Record<Status, string> = {
  pool: "กองกลาง",
  pending: "รอตอบรับ",
  todo: "ต้องทำ",
  doing: "กำลังทำ",
  review: "รอตรวจ",
  done: "เสร็จ",
};

/** สีตามตัวแปร status/* ใน Figma */
export const STATUS_TONE: Record<Status, { rail: string; text: string }> = {
  pool: { rail: "bg-ink-3", text: "text-ink-2" },
  pending: { rail: "bg-attention", text: "text-pending" },
  todo: { rail: "bg-todo", text: "text-todo" },
  doing: { rail: "bg-brand", text: "text-brand" },
  review: { rail: "bg-ink-2", text: "text-ink-2" },
  done: { rail: "bg-done", text: "text-done" },
};

export const PRIORITY_LABEL: Record<Priority, string> = { 1: "ด่วนมาก", 2: "ด่วน", 3: "ปานกลาง", 4: "ปกติ" };

export const REPEAT_LABEL: Record<Repeat, string> = {
  daily: "ทุกวัน",
  weekdays: "วันทำงาน",
  weekly: "ทุกสัปดาห์",
  monthly: "ทุกเดือน",
  yearly: "ทุกปี",
};

/** วันนี้ตามเวลาไทย "YYYY-MM-DD" (server อาจอยู่โซนอื่น) */
export const todayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

export function formatDay(key: string): string {
  return new Intl.DateTimeFormat("th-TH", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${key}T00:00:00Z`),
  );
}

export function dueText(task: Pick<TeamTask, "due_date" | "due_time">, today: string): string {
  if (!task.due_date) return "ไม่มีกำหนด";
  const day = task.due_date === today ? "วันนี้" : formatDay(task.due_date);
  return task.due_time ? `${day} ${task.due_time.slice(0, 5)}` : day;
}

/** เรียง: ความสำคัญ → วันครบกำหนด (ไม่มีไว้ท้าย) → เวลา */
export function compareWork(a: TeamTask, b: TeamTask): number {
  return (
    a.priority - b.priority ||
    (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") ||
    (a.due_time ?? "99").localeCompare(b.due_time ?? "99")
  );
}
