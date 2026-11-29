import "server-only";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { fetchPlan, PLAN_KEY } from "@/lib/plan-data";
import { requireProfile } from "@/lib/profile";
import { fetchCalendar, fetchTodos, fetchDaily, fetchNotifications, fetchPrefs, fetchTask, fetchTeamDay, fetchWork, qk } from "@/lib/queries";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export type Need =
  | { kind: "work" }
  | { kind: "task"; id: string }
  | { kind: "notifications" }
  | { kind: "daily"; teamId: string }
  | { kind: "teamDay"; teamId: string }
  | { kind: "prefs" }
  | { kind: "calendar" }
  | { kind: "todos" }
  | { kind: "plan" };

/**
 * ดึงข้อมูลไว้ล่วงหน้าบนเซิร์ฟเวอร์แล้วส่งให้ TanStack Query ในเบราว์เซอร์ (เปิดหน้าแล้วเห็นงานทันที)
 * ต้องครอบด้วย <Suspense> — ผู้ใช้ใหม่ที่ยังไม่ตั้งชื่อจะถูกพาไปหน้าตั้งชื่อก่อน
 */
export async function Prefetch({ next, needs, children }: { next: string; needs: Need[]; children: ReactNode }) {
  if (!AUTH_ENABLED) redirect("/login");
  const user = await requireProfile(next);
  const db = await createClient();
  const qc = new QueryClient();
  const me = user.id;
  await Promise.all(
    needs.map((n) => {
      switch (n.kind) {
        case "work":
          return qc.prefetchQuery({ queryKey: qk.work, queryFn: () => fetchWork(db, me) });
        case "task":
          return qc.prefetchQuery({ queryKey: qk.task(n.id), queryFn: () => fetchTask(db, n.id, me) });
        case "notifications":
          return qc.prefetchQuery({ queryKey: qk.notifications, queryFn: () => fetchNotifications(db, me) });
        case "daily":
          return qc.prefetchQuery({ queryKey: qk.daily(n.teamId), queryFn: () => fetchDaily(db, n.teamId, me) });
        case "teamDay":
          return qc.prefetchQuery({ queryKey: qk.teamDay(n.teamId), queryFn: () => fetchTeamDay(db, n.teamId) });
        case "prefs":
          return qc.prefetchQuery({ queryKey: qk.prefs, queryFn: () => fetchPrefs(db, me) });
        case "calendar":
          return qc.prefetchQuery({ queryKey: qk.calendar, queryFn: () => fetchCalendar(db) });
        case "plan":
          return qc.prefetchQuery({ queryKey: PLAN_KEY, queryFn: () => fetchPlan(db, me) });
        case "todos":
          return qc.prefetchQuery({ queryKey: qk.todos, queryFn: () => fetchTodos(db, me) });
      }
    }),
  );
  return <HydrationBoundary state={dehydrate(qc)}>{children}</HydrationBoundary>;
}

/** ทีมแรกที่ฉันอยู่ (ใช้เลือกทีมเริ่มต้นของหน้าอัปเดต/ภาพรวมทีม) */
export async function firstTeamId(wanted?: string): Promise<string | null> {
  const db = await createClient();
  const { data } = await db.from("teams").select("id").order("created_at");
  const ids = (data ?? []).map((t) => t.id);
  return wanted && ids.includes(wanted) ? wanted : (ids[0] ?? null);
}
