// คำสั่งลัดตอนพิมพ์เพิ่มงาน เช่น "ส่งรายงาน พรุ่งนี้ 17:00 p1 #โปรเจกต์"
import { addDays, dateKey, parseKey } from "./date";

export type Priority = 1 | 2 | 3 | 4;
export type Repeat = "daily" | "weekdays" | "weekly" | "monthly" | "yearly";
export type Project = { id: string; name: string };

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = parseKey(key);
  return !Number.isNaN(d.getTime()) && dateKey(d) === key;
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
