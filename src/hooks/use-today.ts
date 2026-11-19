"use client";

import { useSyncExternalStore } from "react";
import { dateKey } from "@/lib/date";

const subscribeNoop = () => () => {};

/** วันนี้ตามเวลาในเครื่องผู้ใช้ — ฝั่ง server เป็น null เพื่อไม่ให้ hydration ไม่ตรงกัน */
export function useToday(): string | null {
  return useSyncExternalStore(subscribeNoop, () => dateKey(new Date()), () => null);
}
