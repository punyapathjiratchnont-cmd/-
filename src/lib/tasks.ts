import { addDays, dateKey, parseKey } from "./date";

/** 1 = สำคัญสุด (P1) … 4 = ปกติ — เหมือน Todoist */
export type Priority = 1 | 2 | 3 | 4;

/** ทำซ้ำ: เมื่อติ๊กเสร็จ งานจะเลื่อนไปวันครบกำหนดรอบถัดไปแทนที่จะหายไป */
export type Repeat = "daily" | "weekdays" | "weekly" | "monthly" | "yearly";
export const REPEATS: Repeat[] = ["daily", "weekdays", "weekly", "monthly", "yearly"];

/** แจ้งเตือนก่อนเวลางานกี่นาที (0 = ตรงเวลา) */
export const REMINDER_MINUTES = [0, 10, 30, 60, 1440];
/** งานที่มีวันแต่ไม่ระบุเวลา จะแจ้งเตือนอิงเวลานี้ */
export const DEFAULT_TIME = "09:00";

export type Subtask = { id: string; title: string; done: boolean };

/** รูปที่แนบ — ตัวไฟล์เก็บใน IndexedDB (lib/image-store.ts) ที่นี่เก็บแค่ id กับชื่อ */
export type TaskImage = { id: string; name: string };

export type Task = {
  id: string;
  title: string;
  notes: string;
  /** วันที่ทำ/ครบกำหนด "YYYY-MM-DD" หรือ null = ไม่กำหนดวัน */
  due: string | null;
  /** เวลา "HH:MM" หรือ null */
  time: string | null;
  /** แจ้งเตือนก่อนกี่นาที หรือ null = ไม่แจ้งเตือน */
  reminder: number | null;
  repeat: Repeat | null;
  /** เดดไลน์ (ต่างจาก due: due คือวันที่ตั้งใจทำ, deadline คือวันที่ห้ามเลย) */
  deadline: string | null;
  priority: Priority;
  /** INBOX หรือ id ของโปรเจกต์ */
  project: string;
  labels: string[];
  subtasks: Subtask[];
  images: TaskImage[];
  done: boolean;
  doneAt: string | null;
  createdAt: string;
};

export type Project = { id: string; name: string };

export const INBOX = "inbox";

export function newId(): string {
  // ไม่ใช้ crypto.randomUUID เพราะใช้ไม่ได้บน http:// (เช่นเปิดผ่าน IP ในวง LAN)
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** เติมฟิลด์ที่งานเก่า (ที่สร้างก่อนมีฟีเจอร์ใหม่) ยังไม่มี */
export function normalizeTask(raw: Partial<Task> & Pick<Task, "id" | "title">): Task {
  return {
    notes: "",
    due: null,
    time: null,
    reminder: null,
    repeat: null,
    deadline: null,
    priority: 4,
    project: INBOX,
    labels: [],
    subtasks: [],
    images: [],
    done: false,
    doneAt: null,
    createdAt: "",
    ...raw,
  };
}

/**
 * วันครบกำหนดรอบถัดไปของงานที่ทำซ้ำ — ได้วันที่ "หลัง after" เสมอ
 * (งานที่เลยกำหนดมาหลายวันจะไม่เด้งไปอยู่ในอดีตอีก)
 */
export function nextDue(due: string, repeat: Repeat, after: string): string {
  let current = due;
  for (let i = 0; i < 800; i++) {
    current = stepRepeat(current, repeat);
    if (current > after) return current;
  }
  return current;
}

function stepRepeat(key: string, repeat: Repeat): string {
  const d = parseKey(key);
  switch (repeat) {
    case "daily":
      d.setDate(d.getDate() + 1);
      break;
    case "weekdays":
      do d.setDate(d.getDate() + 1);
      while (d.getDay() === 0 || d.getDay() === 6);
      break;
    case "weekly":
      d.setDate(d.getDate() + 7);
      break;
    case "monthly": {
      const day = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
      break;
    }
    case "yearly": {
      const month = d.getMonth();
      const day = d.getDate();
      d.setDate(1);
      d.setFullYear(d.getFullYear() + 1);
      d.setMonth(month);
      d.setDate(Math.min(day, new Date(d.getFullYear(), month + 1, 0).getDate()));
      break;
    }
  }
  return dateKey(d);
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = parseKey(key);
  return !Number.isNaN(d.getTime()) && dateKey(d) === key;
}

/** เรียงงาน: ความสำคัญ → วันครบกำหนด (ไม่มีวันไว้ท้าย) → เวลา → เวลาที่สร้าง */
export function compareTasks(a: Task, b: Task): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  if (a.due !== b.due) {
    if (!a.due) return 1;
    if (!b.due) return -1;
    return a.due < b.due ? -1 : 1;
  }
  if (a.time !== b.time) {
    if (!a.time) return 1;
    if (!b.time) return -1;
    return a.time < b.time ? -1 : 1;
  }
  if (a.createdAt === b.createdAt) return 0;
  return a.createdAt < b.createdAt ? -1 : 1;
}

export type QuickAddResult = {
  title: string;
  due: string | null;
  time: string | null;
  repeat: Repeat | null;
  priority: Priority | null;
  project: string | null;
};

const REPEAT_WORDS: Record<string, Repeat> = {
  daily: "daily",
  everyday: "daily",
  ทุกวัน: "daily",
  weekdays: "weekdays",
  วันทำงาน: "weekdays",
  weekly: "weekly",
  ทุกสัปดาห์: "weekly",
  monthly: "monthly",
  ทุกเดือน: "monthly",
  yearly: "yearly",
  ทุกปี: "yearly",
};

/**
 * แยกคำสั่งลัดจากข้อความ (แบบ Todoist): `p1`–`p4`, `today`/`วันนี้`, `tomorrow`/`พรุ่งนี้`,
 * `2026-12-25`, เวลา `14:30`, ทำซ้ำ `daily`/`weekly`/`ทุกวัน`…, `#ชื่อโปรเจกต์` (ชื่อไม่มีเว้นวรรค)
 * ที่เหลือเป็นชื่องาน
 */
export function parseQuickAdd(input: string, today: string, projects: Project[]): QuickAddResult {
  let due: string | null = null;
  let time: string | null = null;
  let repeat: Repeat | null = null;
  let priority: Priority | null = null;
  let project: string | null = null;
  const words: string[] = [];

  for (const word of input.trim().split(/\s+/)) {
    const w = word.toLowerCase();
    if (/^p[1-4]$/.test(w)) priority = Number(w[1]) as Priority;
    else if (w === "today" || w === "วันนี้") due = today;
    else if (w === "tomorrow" || w === "พรุ่งนี้") due = addDays(today, 1);
    else if (isValidDateKey(w)) due = w;
    else if (/^([01]?\d|2[0-3]):[0-5]\d$/.test(w)) time = w.padStart(5, "0");
    else if (REPEAT_WORDS[w]) repeat = REPEAT_WORDS[w];
    else if (w.length > 1 && w.startsWith("#")) {
      const found = projects.find((p) => p.name.toLowerCase() === w.slice(1));
      if (found) project = found.id;
      else words.push(word);
    } else if (word) words.push(word);
  }

  return { title: words.join(" "), due, time, repeat, priority, project };
}
