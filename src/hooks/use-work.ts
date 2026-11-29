"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useSuspenseQuery } from "@tanstack/react-query";
import { fetchCalendar, fetchTodos, fetchDaily, fetchNotifications, fetchPrefs, fetchTask, fetchTeamDay, fetchWork, qk } from "@/lib/queries";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

/** Supabase ในเบราว์เซอร์ (ตัวเดียวทั้งแอป) ใช้ session จาก cookie เดียวกับเซิร์ฟเวอร์ */
export const browserDb = () => createBrowserClient(SUPABASE_URL, SUPABASE_KEY);

// ข้อมูลถูกดึงไว้ให้แล้วตอนเปิดหน้า (HydrationBoundary) จึงไม่ต้องรอ — แล้วอัปเดตเองเมื่อมีการเปลี่ยนแปลง
export const useWork = () => useSuspenseQuery({ queryKey: qk.work, queryFn: () => fetchWork(browserDb()) }).data;
export const useTask = (id: string) => useSuspenseQuery({ queryKey: qk.task(id), queryFn: () => fetchTask(browserDb(), id) }).data;
export const useNotifications = () => useSuspenseQuery({ queryKey: qk.notifications, queryFn: () => fetchNotifications(browserDb()) }).data;
export const useDaily = (teamId: string) => useSuspenseQuery({ queryKey: qk.daily(teamId), queryFn: () => fetchDaily(browserDb(), teamId) }).data;
export const useTeamDay = (teamId: string) => useSuspenseQuery({ queryKey: qk.teamDay(teamId), queryFn: () => fetchTeamDay(browserDb(), teamId) }).data;
export const usePrefs = () => useSuspenseQuery({ queryKey: qk.prefs, queryFn: () => fetchPrefs(browserDb()) }).data;
// คนอื่นในทีมแก้ปฏิทินได้ตลอด จึงดึงใหม่ทุก 30 วินาทีขณะเปิดหน้าอยู่
export const useCalendar = () => useSuspenseQuery({ queryKey: qk.calendar, queryFn: () => fetchCalendar(browserDb()), refetchInterval: 30_000 }).data;
export const useTodos = () => useSuspenseQuery({ queryKey: qk.todos, queryFn: () => fetchTodos(browserDb()), refetchInterval: 30_000 }).data;
