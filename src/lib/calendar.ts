// ชนิดข้อมูลและตัวช่วยของปฏิทินทีม ใช้ได้ทั้งเซิร์ฟเวอร์และเบราว์เซอร์
import { addDays, dateKey, parseKey } from "@/lib/date";

/** สีของเป้าหมาย — ต้องตรงกับ check constraint ในตาราง team_goals */
export const GOAL_COLOR_KEYS = ["blue", "green", "orange", "red", "purple", "sky"] as const;
export type GoalColor = (typeof GOAL_COLOR_KEYS)[number];
export const GOAL_COLORS: Record<GoalColor, string> = {
  blue: "#282b4a",
  green: "#1c7c4a",
  orange: "#d97a22",
  red: "#c8362b",
  purple: "#8a3fd0",
  sky: "#1789b8",
};

export const GOAL_TINTS: Record<GoalColor, string> = {
  blue: "#dcdad3",
  green: "#dff5ea",
  orange: "#fff0dc",
  red: "#fde6e4",
  purple: "#f3e8ff",
  sky: "#e0f4fc",
};

export type PointKind = "event" | "task";

export type ParsedPoint = {
  kind: PointKind;
  startTime: string;
  endTime: string;
  text: string;
};

/** แยกประเภท (กิจกรรม/งาน) และเวลา ออกจากชื่อ checkpoint ที่เก็บในฐานข้อมูล */
export function parsePointTitle(raw: string): ParsedPoint {
  let s = raw.trim();
  let kind: PointKind = "task";
  if (s.startsWith("[event] ")) {
    kind = "event";
    s = s.slice(8).trim();
  }
  const m = s.match(/^(\d{2}:\d{2})(?:-(\d{2}:\d{2}))?\s+([\s\S]+)$/);
  if (m) {
    return { kind, startTime: m[1], endTime: m[2] ?? "", text: m[3].trim() };
  }
  return { kind, startTime: "", endTime: "", text: s };
}

/** รวมประเภท + เวลา + ชื่อ เพื่อเก็บในคอลัมน์ title โดยไม่ต้องเพิ่มคอลัมน์ SQL */
export function encodePointTitle({ kind, startTime, endTime, text }: ParsedPoint): string {
  const prefix = kind === "event" ? "[event] " : "";
  const time = startTime ? (endTime ? `${startTime}-${endTime} ` : `${startTime} `) : "";
  return `${prefix}${time}${text.trim()}`.slice(0, 120);
}

export type Goal = { id: string; name: string; color: GoalColor };
export type Checkpoint = { id: string; goal_id: string; title: string; due_date: string; done_at: string | null };
/** month = วันแรกของเดือน "YYYY-MM-01" */
export type MonthTopic = { id: string; month: string; title: string; profiles: { display_name: string } | null };
/** topics = null คือยังไม่มีตารางแผนรายเดือน */
export type CalendarData = { ready: boolean; teamId: string | null; goals: Goal[]; points: Checkpoint[]; topics: MonthTopic[] | null };

/** ช่องทั้งหมดของตารางเดือน (เริ่มวันอาทิตย์ เต็มสัปดาห์) — month นับ 0-11 */
export function monthCells(year: number, month: number): string[] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const start = addDays(dateKey(first), -first.getDay());
  const total = Math.ceil((first.getDay() + days) / 7) * 7;
  return Array.from({ length: total }, (_, i) => addDays(start, i));
}

export const monthOf = (key: string) => {
  const d = parseKey(key);
  return { year: d.getFullYear(), month: d.getMonth() };
};
