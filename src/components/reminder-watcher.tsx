"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/hooks/use-settings";
import { useTasks } from "@/hooks/use-tasks";
import { formatDay, parseKey } from "@/lib/date";
import { DEFAULT_TIME, isValidDateKey, parseJson, type Task } from "@/lib/tasks";

const CHECK_EVERY_MS = 20_000;
const GRACE_MS = 12 * 60 * 60 * 1000; // ไม่เตือนย้อนหลังเกิน 12 ชม. (เช่นเปิดเว็บหลังจากวันผ่านไปนาน)

type Alert = { key: string; title: string; when: string };

function fireTime(task: Task): number | null {
  if (!task.due || !isValidDateKey(task.due) || task.reminder === null || !Number.isFinite(task.reminder)) {
    return null;
  }
  const [h, m] = (task.time ?? DEFAULT_TIME).split(":").map(Number);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  const at = parseKey(task.due);
  at.setHours(h, m, 0, 0);
  const ts = at.getTime() - task.reminder * 60_000;
  return Number.isFinite(ts) ? ts : null;
}

/**
 * เช็คงานที่ตั้งแจ้งเตือนไว้ทุก 20 วินาที แล้วเตือนด้วยแถบในหน้าเว็บ (+ การแจ้งเตือนของเบราว์เซอร์ถ้าอนุญาตไว้)
 * ทำงานเฉพาะตอนเปิดเว็บค้างไว้ — ไม่ใช่การแจ้งเตือนจากเซิร์ฟเวอร์
 */
export function ReminderWatcher({ userKey }: { userKey: string }) {
  const t = useT();
  const { tasks } = useTasks(userKey);
  const tasksRef = useRef<Task[]>(tasks);
  const seenRef = useRef<Set<string>>(new Set());
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  useEffect(() => {
    const remindedKey = `calender:${userKey}:reminded`;
    seenRef.current = new Set();

    const check = () => {
      const now = Date.now();
      let reminded: Record<string, number> = {};
      try {
        const parsed = parseJson<unknown>(window.localStorage.getItem(remindedKey), {});
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          reminded = parsed as Record<string, number>;
        }
      } catch {
        return;
      }
      const fresh: Alert[] = [];

      for (const task of tasksRef.current) {
        if (task.done) continue;
        const at = fireTime(task);
        if (at === null || now < at || now - at > GRACE_MS) continue;
        const key = `${task.id}@${at}`;
        if (reminded[key] || seenRef.current.has(key)) continue;
        reminded[key] = now;
        seenRef.current.add(key);
        const when = `${formatDay(task.due!)}${task.time ? ` ${task.time}` : ""}`;
        fresh.push({ key, title: task.title, when });
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          try {
            new Notification(task.title, { body: when, tag: key });
          } catch {
            // บางเบราว์เซอร์มือถือไม่รองรับ constructor นี้ — แถบในหน้าเว็บยังเตือนอยู่
          }
        }
      }

      if (!fresh.length) return;
      // ล้างบันทึกที่เก่าเกิน 3 วัน แล้วเก็บ
      for (const k of Object.keys(reminded)) if (now - reminded[k] > 3 * 24 * 60 * 60 * 1000) delete reminded[k];
      try {
        window.localStorage.setItem(remindedKey, JSON.stringify(reminded));
      } catch {
        // storage เต็ม/ปิดอยู่: seenRef ยังกันแจ้งเตือนซ้ำในแท็บนี้ไว้
      }
      setAlerts((prev) => {
        const existing = new Set(prev.map((a) => a.key));
        const unique = fresh.filter((a) => !existing.has(a.key));
        return unique.length ? [...prev, ...unique] : prev;
      });
    };

    check();
    const id = setInterval(check, CHECK_EVERY_MS);
    return () => {
      clearInterval(id);
      setAlerts([]);
    };
  }, [userKey]);

  if (!alerts.length) return null;

  return (
    <div
      role="region"
      aria-label={t("rem.title")}
      className="fixed inset-x-3 top-3 z-[60] flex flex-col gap-2 sm:left-auto sm:right-4 sm:w-96"
    >
      {alerts.map((a) => (
        <div
          key={a.key}
          role="alert"
          className="flex items-start gap-3 rounded-2xl border-2 border-cream bg-indigo px-4 py-3 text-cream shadow-xl"
        >
          <span aria-hidden="true" className="pt-0.5 text-xl leading-none">
            ⏰
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t("rem.title")}</p>
            <p className="break-words">{a.title}</p>
            <p className="text-sm opacity-75">{t("rem.at", { when: a.when })}</p>
          </div>
          <button
            type="button"
            onClick={() => setAlerts((prev) => prev.filter((x) => x.key !== a.key))}
            aria-label={t("rem.dismiss")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl leading-none hover:bg-cream hover:text-indigo"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
