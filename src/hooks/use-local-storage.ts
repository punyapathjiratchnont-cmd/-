"use client";

import { useCallback, useSyncExternalStore } from "react";

const EVENT = "calender-storage";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

type Updater = string | null | ((prev: string | null) => string | null);

/**
 * อ่าน/เขียน localStorage แบบ SSR-safe (ฝั่ง server ได้ null เสมอ จึงไม่เกิด hydration mismatch)
 * ทุกคอมโพเนนต์ที่ใช้คีย์เดียวกันจะอัปเดตพร้อมกัน (ปฏิทิน ↔ รายการงาน)
 * ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น จนกว่าจะต่อฐานข้อมูล
 */
export function useLocalStorage(key: string): [string | null, (value: Updater) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );

  const set = useCallback(
    (value: Updater) => {
      try {
        // อ่านค่าล่าสุดจาก storage ตรง ๆ กันการเขียนทับกันเมื่อกดรัว ๆ
        const next = typeof value === "function" ? value(window.localStorage.getItem(key)) : value;
        if (next === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, next);
      } catch {
        // private mode / storage เต็ม: ข้ามไป
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );

  return [raw, set];
}
