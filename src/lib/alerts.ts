// กระดิ่งแจ้งเตือน: อ่านจากตาราง notifications อย่างเดียว (ทุกเหตุการณ์ฐานข้อมูลเขียนลงตารางนี้ก่อนเสมอ
// แล้ว Push / อีเมล / ช่องทางอื่นในอนาคตอ่านจากที่เดียวกัน) — RLS ให้อ่านและทำเครื่องหมายอ่านแล้วได้เฉพาะของตัวเอง
// สรุปแผนเดือนใหม่เป็นหน้าต่างเด้งแยก คำนวณจากปฏิทินโดยตรง
import type { SupabaseClient } from "@supabase/supabase-js";
import { safePath } from "@/lib/safe-path";
import { parsePointTitle } from "@/lib/calendar";
import { formatDay } from "@/lib/date";
import { ALERT, CAL } from "@/lib/th";
import { todayKey } from "@/lib/work";

export type AlertKind = "given" | "central" | "calendar" | "today" | "left" | "review" | "talk" | "other";

export type Alert = {
  /** id ของแถวใน notifications */
  id: string;
  kind: AlertKind;
  title: string;
  lines: string[];
  at: number;
  href: string;
  unread: boolean;
};

export type MonthSummary = { month: string; label: string; plans: string[]; points: string[] };
export type AlertData = { me: string; alerts: Alert[]; unread: number; summary: MonthSummary | null };

const DAYS = 14;

const KIND: Record<string, AlertKind> = {
  assigned: "given",
  accepted: "given",
  rejected: "given",
  postpone_requested: "given",
  postpone_answered: "given",
  central: "central",
  calendar: "calendar",
  calendar_today: "today",
  due_soon: "today",
  pending_reminder: "today",
  daily_reminder: "today",
  project_update: "today",
  review_requested: "review",
  review_reminder: "review",
  changes_requested: "review",
  approved: "review",
  member_left: "left",
  mention: "talk",
  watch: "talk",
  nudge: "talk",
  help: "talk",
  help_team: "talk",
};

const pointText = (title: string) => {
  const p = parsePointTitle(title);
  return p.startTime ? `${p.text} (${p.startTime}${p.endTime ? `-${p.endTime}` : ""})` : p.text;
};

async function monthSummary(db: SupabaseClient): Promise<MonthSummary | null> {
  const team = await db.from("teams").select("id").order("created_at").limit(1).maybeSingle();
  const teamId = team.data?.id as string | undefined;
  if (!teamId) return null;
  const month = todayKey().slice(0, 7);
  const [year, m] = month.split("-").map(Number);
  const lastDay = `${month}-${String(new Date(year, m, 0).getDate()).padStart(2, "0")}`;
  const [points, topics] = await Promise.all([
    db.from("checkpoints").select("title, due_date, team_goals!inner(team_id)").eq("team_goals.team_id", teamId).gte("due_date", `${month}-01`).lte("due_date", lastDay).order("due_date").limit(200),
    db.from("month_topics").select("title").eq("team_id", teamId).eq("month", `${month}-01`).order("created_at"),
  ]);
  const summary: MonthSummary = {
    month,
    label: `${CAL.months[m - 1]} ${year}`,
    plans: ((topics.data ?? []) as { title: string }[]).map((t) => t.title),
    points: ((points.data ?? []) as unknown as { title: string; due_date: string }[]).map((p) => `${formatDay(p.due_date)} · ${pointText(p.title)}`),
  };
  return summary.plans.length || summary.points.length ? summary : null;
}

export async function fetchAlerts(db: SupabaseClient): Promise<AlertData> {
  const { data: auth } = await db.auth.getSession();
  const me = auth.session?.user.id ?? "";
  if (!me) return { me, alerts: [], unread: 0, summary: null };

  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString();
  const [rows, unread, summary] = await Promise.all([
    db.from("notifications").select("id, type, body, url, count, read_at, created_at").eq("user_id", me).gte("created_at", since).order("created_at", { ascending: false }).limit(80),
    db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me).is("read_at", null),
    monthSummary(db),
  ]);

  const alerts = ((rows.data ?? []) as { id: string; type: string; body: string; url: string; count: number; read_at: string | null; created_at: string }[]).map((n) => ({
    id: n.id,
    kind: KIND[n.type] ?? "other",
    title: n.body,
    lines: n.count > 1 ? [ALERT.more(n.count)] : [],
    at: Date.parse(n.created_at),
    href: safePath(n.url, "/todo"),
    unread: !n.read_at,
  }));
  return { me, alerts, unread: unread.count ?? alerts.filter((a) => a.unread).length, summary };
}

/** ทำเครื่องหมายอ่านแล้ว (ids ว่าง = อ่านทั้งหมด) */
export async function markAlertsRead(db: SupabaseClient, me: string, ids?: string[]) {
  let query = db.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me).is("read_at", null);
  if (ids?.length) query = query.in("id", ids);
  return (await query).error;
}
