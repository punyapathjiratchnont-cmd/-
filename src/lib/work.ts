// ชนิดข้อมูลและข้อความของงานทีม (ใช้ได้ทั้งฝั่ง server และ client)
import type { Priority, Repeat } from "@/lib/tasks";

export type Status = "pool" | "pending" | "todo" | "doing" | "review" | "done";

export type TaskType = "single" | "split" | "together" | "checklist";

export type TeamTask = {
  id: string;
  project_id: string;
  parent_id: string | null;
  task_type: TaskType;
  coordinator_id: string | null;
  completed_at: string | null;
  title: string;
  description: string;
  status: Status;
  owner_id: string | null;
  reviewer_id: string | null;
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
  deleted_at: string | null;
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
  review: { rail: "bg-review", text: "text-review" },
  done: { rail: "bg-done", text: "text-done" },
};

/** มีสองระดับ: 1 = สูง, 4 = ปกติ */
export const TYPE_LABEL: Record<TaskType, string> = {
  single: "งานเดี่ยว",
  split: "แบ่งงานย่อย",
  together: "ทำพร้อมกัน",
  checklist: "ทุกคนทำเหมือนกัน",
};

export type Participant = { task_id: string; user_id: string; role: "member" | "helper"; done: boolean };

/** วันที่ตามเวลาไทยของเวลา ISO */
export const bkkDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(iso));

export function addDaysKey(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const PRIORITY_LABEL = { 4: "ปกติ", 1: "สูง" } as const;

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

/** จำนวนวันที่เลยกำหนด (0 = ยังไม่เลย หรือเสร็จแล้ว) */
export function daysLate(task: Pick<TeamTask, "due_date" | "status">, today: string): number {
  if (!task.due_date || task.status === "done" || task.due_date >= today) return 0;
  return Math.round((Date.parse(today) - Date.parse(task.due_date)) / 86_400_000);
}

/** เรียง: ความสำคัญ → วันครบกำหนด (ไม่มีไว้ท้าย) → เวลา */
export function compareWork(a: TeamTask, b: TeamTask): number {
  return (
    a.priority - b.priority ||
    (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") ||
    (a.due_time ?? "99").localeCompare(b.due_time ?? "99")
  );
}
