"use client";

import { useRef, useState } from "react";
import { Chevron } from "@/components/dropdown";
import { useT } from "@/hooks/use-settings";
import { addDays, dateKey, formatDay, MONTHS, pad } from "@/lib/date";

const SIZES = {
  sm: "px-3 py-1.5 text-sm",
  md: "px-3 py-2",
};

const INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

/** เลือกวันที่แบบ Todoist: ปุ่มลัด (Today / Tomorrow / Next week / No date) + ปฏิทินเล็ก ใช้แทน <input type="date"> */
export function DatePicker({
  value,
  onChange,
  today,
  size = "sm",
  className = "",
}: {
  /** "YYYY-MM-DD" หรือ "" = ไม่กำหนดวัน */
  value: string;
  onChange: (value: string) => void;
  today: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(today.slice(0, 7)); // เดือนที่กำลังดู "YYYY-MM"
  const triggerRef = useRef<HTMLButtonElement>(null);

  const tomorrow = addDays(today, 1);
  const nextWeek = addDays(today, 7);
  const label = !value
    ? t("dp.noDate")
    : value === today
      ? t("dp.today")
      : value === tomorrow
        ? t("dp.tomorrow")
        : formatDay(value);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  const pick = (v: string) => {
    onChange(v);
    close();
  };
  const toggle = () => {
    if (!open) setShown((value || today).slice(0, 7));
    setOpen((o) => !o);
  };

  const [sy, sm] = shown.split("-").map(Number);
  const first = new Date(sy, sm - 1, 1);
  const cells = Array.from({ length: 42 }, (_, i) => new Date(sy, sm - 1, 1 - first.getDay() + i));
  const rows = Math.ceil((first.getDay() + new Date(sy, sm, 0).getDate()) / 7);
  const moveMonth = (delta: number) => {
    const d = new Date(sy, sm - 1 + delta, 1);
    setShown(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };

  const quick = [
    { text: t("dp.today"), key: today },
    { text: t("dp.tomorrow"), key: tomorrow },
    { text: t("dp.nextWeek"), key: nextWeek },
  ];

  return (
    <div
      className={`relative ${className}`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.preventDefault(); // ไม่ให้ Esc ไปปิด <dialog> ที่ครอบอยู่
          close();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t("dp.aria", { label })}
        onClick={toggle}
        className={`flex w-full items-center gap-2 rounded-lg border-2 border-indigo bg-transparent text-left transition-colors hover:bg-cream-dark ${SIZES[size]}`}
      >
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" aria-hidden="true">
          <rect x="2" y="3" width="12" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M2 7h12M5 1.5v3M11 1.5v3" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
        <span className="flex-1 truncate">{label}</span>
        <Chevron open={open} />
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-label={t("dp.dialog")}
            className="absolute left-0 z-50 mt-1 w-64 max-w-[88vw] rounded-xl border-2 border-indigo bg-cream p-2 shadow-lg"
          >
            <ul className="border-b border-indigo/30 pb-2">
              {quick.map((q) => (
                <li key={q.text}>
                  <button
                    type="button"
                    onClick={() => pick(q.key)}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-sm hover:bg-cream-dark"
                  >
                    <span>{q.text}</span>
                    <span className="font-label text-xs uppercase tracking-wide opacity-60">
                      {formatDay(q.key)}
                    </span>
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => pick("")}
                  className="flex w-full items-center rounded-lg px-3 py-1.5 text-left text-sm hover:bg-cream-dark"
                >
                  {t("dp.noDate")}
                </button>
              </li>
            </ul>

            <div className="flex items-center justify-between px-1 pt-2">
              <span className="font-label text-sm uppercase tracking-wide">
                {MONTHS[sm - 1]} {sy}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => moveMonth(-1)}
                  aria-label={t("cal.prevMonth")}
                  className="rounded-full px-2 py-0.5 hover:bg-cream-dark"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => moveMonth(1)}
                  aria-label={t("cal.nextMonth")}
                  className="rounded-full px-2 py-0.5 hover:bg-cream-dark"
                >
                  ›
                </button>
              </div>
            </div>

            <div className="mt-1 grid grid-cols-7 text-center">
              {INITIALS.map((d, i) => (
                <span key={i} className="py-1 font-label text-xs uppercase opacity-60">
                  {d}
                </span>
              ))}
              {cells.slice(0, rows * 7).map((d) => {
                const key = dateKey(d);
                const inMonth = d.getMonth() === sm - 1;
                const selected = key === value;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => pick(key)}
                    aria-label={`${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`}
                    aria-pressed={selected}
                    className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-sm ${
                      selected
                        ? "bg-indigo text-cream"
                        : `hover:bg-cream-dark ${key === today ? "border-2 border-indigo" : ""} ${
                            inMonth ? "" : "opacity-35"
                          }`
                    }`}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
