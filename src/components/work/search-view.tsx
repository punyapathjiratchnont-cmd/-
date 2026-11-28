"use client";

import { useEffect, useMemo, useState } from "react";
import { inputClass, secondaryButtonClass } from "@/components/ui-classes";
import { groupClass } from "@/components/team-ui";
import { TaskRow } from "@/components/work/task-row";
import { useWork } from "@/hooks/use-work";
import { ACTION, FIELD, STATUS, TEXT } from "@/lib/th";
import { addDaysKey, compareWork, todayKey, type Status } from "@/lib/work";

type Filters = { q: string; owner: string; status: string; due: string };
type View = Filters & { name: string };
const EMPTY: Filters = { q: "", owner: "", status: "", due: "" };
const STORE = "calender:saved-views";

function loadViews(): View[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** ค้นหาทันทีขณะพิมพ์ + กรอง + บันทึกเป็นมุมมอง (เก็บในเครื่องนี้) */
export function SearchView() {
  const { tasks, members, me, names, colors, progress } = useWork();
  const today = todayKey();
  const people = [...new Map(members.map((m) => [m.user_id, m.name]))].map(([id, name]) => ({ id, name }));
  const [f, setF] = useState<Filters>(EMPTY);
  const [views, setViews] = useState<View[]>([]);
  useEffect(() => {
    const t = setTimeout(() => setViews(loadViews()), 0);
    return () => clearTimeout(t);
  }, []);

  const persist = (next: View[]) => {
    setViews(next);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {
      // ไม่มีที่เก็บก็ใช้ได้แค่รอบนี้
    }
  };

  const results = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const weekEnd = addDaysKey(today, 7);
    return tasks
      .filter((t) => {
        if (q) {
          const hay = [t.title, t.description, t.owner_id ? names[t.owner_id] : "", ...t.labels].join(" ").toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (f.owner && t.owner_id !== (f.owner === "me" ? me : f.owner)) return false;
        if (f.status && t.status !== f.status) return false;
        if (f.due === "late" && !(t.due_date && t.due_date < today && t.status !== "done")) return false;
        if (f.due === "today" && t.due_date !== today) return false;
        if (f.due === "week" && !(t.due_date && t.due_date >= today && t.due_date <= weekEnd)) return false;
        return true;
      })
      .sort(compareWork)
      .slice(0, 100);
  }, [f, tasks, names, me, today]);

  const select = `${inputClass} sm:w-auto`;
  return (
    <>
      <input
        id="search-input"
        type="search"
        autoFocus
        value={f.q}
        onChange={(e) => setF({ ...f, q: e.target.value })}
        placeholder={FIELD.searchPlaceholder}
        aria-label={FIELD.searchPlaceholder}
        className={inputClass}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <select aria-label={FIELD.owner} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} className={select}>
          <option value="">{FIELD.everyone}</option>
          <option value="me">{FIELD.mine}</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select aria-label={TEXT.groupStatus} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className={select}>
          <option value="">{FIELD.allStatus}</option>
          {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
        </select>
        <select aria-label={FIELD.due} value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} className={select}>
          <option value="">{FIELD.allDue}</option>
          <option value="late">{FIELD.dueLate}</option>
          <option value="today">{FIELD.dueToday}</option>
          <option value="week">{FIELD.dueWeek}</option>
        </select>
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={() => {
            const name = window.prompt(FIELD.viewName, FIELD.viewDefault)?.trim();
            if (name) persist([...views.filter((v) => v.name !== name), { ...f, name }]);
          }}
        >
          {ACTION.saveView}
        </button>
      </div>
      {views.length ? (
        <div className="flex flex-wrap gap-2">
          {views.map((v) => (
            <span key={v.name} className="flex items-center rounded-full bg-surface text-[13px] font-semibold">
              <button type="button" onClick={() => setF({ q: v.q, owner: v.owner, status: v.status, due: v.due })} className="min-h-9 px-3.5">
                {v.name}
              </button>
              <button type="button" aria-label={TEXT.deleteView(v.name)} onClick={() => persist(views.filter((x) => x.name !== v.name))} className="min-h-9 px-2 text-ink-3">
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <p className="text-[13px] text-ink-2">{results.length ? TEXT.results(results.length) : TEXT.noResults}</p>
      <div className={groupClass}>
        {results.map((t) => (
          <TaskRow key={t.id} task={t} today={today} names={names} colors={colors} progress={progress[t.id]} />
        ))}
      </div>
    </>
  );
}
