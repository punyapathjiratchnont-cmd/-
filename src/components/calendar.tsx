"use client";

import { useMemo, useRef, useState } from "react";
import { PriorityFlag, TaskCheckbox, TaskMeta } from "@/components/task-item";
import { TaskDetail } from "@/components/task-detail";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { useT } from "@/hooks/use-settings";
import { useTasks } from "@/hooks/use-tasks";
import { useToday } from "@/hooks/use-today";
import { addDays, dateKey, formatDayFull, formatDayWithYear, MONTHS, pad, WEEKDAYS } from "@/lib/date";
import { compareTasks, INBOX, parseJson, parseQuickAdd, type Task } from "@/lib/tasks";

const NOTE_LINES = 3;
const MAX_TASKS_IN_CELL = 2;

export function Calendar({ userKey }: { userKey: string }) {
  const tr = useT();
  const today = useToday();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null); // วันที่เลือก (null = วันนี้)
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [taskDraft, setTaskDraft] = useState("");
  const panelRef = useRef<HTMLElement>(null);

  const [rawDays, setRawDays] = useLocalStorage(`calender:${userKey}:days`);
  const days = parseJson<Record<string, string>>(rawDays, {});

  // งานจากหน้า /tasks — จัดกลุ่มตามวันเพื่อโชว์ในช่องวันและในแผงใต้ปฏิทิน
  const { tasks, projects, addTask, completeTask } = useTasks(userKey);
  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of [...tasks].sort(compareTasks)) {
      if (!t.due) continue;
      map.set(t.due, [...(map.get(t.due) ?? []), t]);
    }
    return map;
  }, [tasks]);

  // เดือนที่กำลังดู (ยังไม่รู้จนกว่าจะรู้ "วันนี้" ฝั่ง client)
  let view: Date | null = null;
  if (today) {
    const [ty, tm] = today.split("-").map(Number);
    view = new Date(ty, tm - 1 + offset, 1);
  }
  const monthId = view ? `${view.getFullYear()}-${pad(view.getMonth() + 1)}` : "pending";
  const [rawMonthNotes, setRawMonthNotes] = useLocalStorage(`calender:${userKey}:month:${monthId}`);

  if (!today || !view) return <CalendarSkeleton />;

  const tomorrow = addDays(today, 1);
  const year = view.getFullYear();
  const month = view.getMonth();
  const firstWeekday = view.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weeks = Math.ceil((firstWeekday + daysInMonth) / 7);
  const cells = Array.from(
    { length: weeks * 7 },
    (_, i) => new Date(year, month, 1 - firstWeekday + i),
  );

  const monthNotes = parseJson<string[]>(rawMonthNotes, []);
  const setMonthLine = (index: number, value: string) => {
    const next = Array.from({ length: NOTE_LINES }, (_, i) => monthNotes[i] ?? "");
    next[index] = value;
    setRawMonthNotes(next.some(Boolean) ? JSON.stringify(next) : null);
  };

  const day = selected ?? today;
  const dayTasks = tasksByDate.get(day) ?? [];
  const dayNote = days[day] ?? "";
  const setDayNote = (value: string) => {
    const next = { ...days };
    if (value.trim()) next[day] = value;
    else delete next[day];
    setRawDays(Object.keys(next).length ? JSON.stringify(next) : null);
  };

  const selectDay = (key: string) => {
    setSelected(key);
    // มือถือ: เลื่อนลงมาให้เห็นรายการงานของวันที่เลือก
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  const addTaskForDay = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQuickAdd(taskDraft, today, projects);
    if (!parsed.title) return;
    addTask({
      title: parsed.title,
      due: parsed.due ?? day,
      time: parsed.time,
      repeat: parsed.repeat,
      priority: parsed.priority ?? 4,
      project: parsed.project ?? INBOX,
    });
    setTaskDraft("");
  };

  const title = `${MONTHS[month]} ${String(year).slice(2)}`;

  return (
    <section aria-label={tr("cal.label")} className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <h1
        className="text-center font-display text-7xl lowercase leading-none sm:text-9xl"
        aria-live="polite"
      >
        <span className="sr-only">
          {MONTHS[month]} {year}
        </span>
        <span aria-hidden="true">{title}</span>
      </h1>

      <div className="flex items-center justify-between font-label text-sm uppercase tracking-wide">
        <div className="flex gap-2">
          <NavButton label={tr("cal.prevMonth")} onClick={() => setOffset((o) => o - 1)}>
            ‹ {tr("cal.prev")}
          </NavButton>
          <NavButton label={tr("cal.nextMonth")} onClick={() => setOffset((o) => o + 1)}>
            {tr("cal.next")} ›
          </NavButton>
        </div>
        <NavButton
          label={tr("cal.backToToday")}
          onClick={() => {
            setOffset(0);
            setSelected(null);
          }}
          disabled={offset === 0 && selected === null}
        >
          {tr("cal.today")}
        </NavButton>
      </div>

      {/* ตารางเดือน: เส้นกริดใช้ gap-px บนพื้น indigo */}
      <div className="grid grid-cols-7 gap-px border border-indigo bg-indigo" role="grid">
        {WEEKDAYS.map((name) => (
          <div
            key={name}
            role="columnheader"
            className="bg-cream py-2 text-center font-label text-[0.7rem] uppercase tracking-wide sm:py-3 sm:text-sm"
          >
            <span className="sm:hidden">{name.slice(0, 3)}</span>
            <span className="hidden sm:inline">{name}</span>
          </div>
        ))}

        {cells.map((date) => {
          const key = dateKey(date);
          const inMonth = date.getMonth() === month;
          const isToday = key === today;
          const isSelected = key === day;
          const note = days[key];
          const cellTasks = tasksByDate.get(key) ?? [];
          const pending = cellTasks.filter((t) => !t.done).length;
          return (
            <button
              key={key}
              type="button"
              role="gridcell"
              aria-selected={isSelected}
              onClick={() => selectDay(key)}
              aria-label={`${formatDayWithYear(key)}${cellTasks.length ? `, ${tr("cal.cellTasks", { n: cellTasks.length, p: pending })}` : ""}${note ? `: ${note}` : ""}`}
              className={`flex min-h-20 flex-col items-start gap-1 bg-cream p-1.5 text-left transition-colors hover:bg-cream-dark focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo sm:min-h-36 sm:p-3 ${
                isSelected ? "shadow-[inset_0_0_0_3px_var(--indigo)]" : ""
              }`}
            >
              <span
                className={`font-label text-sm tracking-wide sm:text-base ${
                  inMonth ? "" : "opacity-35"
                } ${isToday ? "rounded-full bg-indigo px-2 py-0.5 text-cream" : ""}`}
              >
                {pad(date.getDate())}
              </span>

              {/* มือถือ: ช่องเล็ก โชว์เป็นจุดแทนชื่องาน (จุดทึบ = เสร็จแล้ว) แตะเพื่อดูรายการใต้ปฏิทิน */}
              {cellTasks.length || note ? (
                <span className="flex flex-wrap items-center gap-1 sm:hidden" aria-hidden="true">
                  {note ? <span className="text-xs leading-none">✎</span> : null}
                  {cellTasks.slice(0, 6).map((t) => (
                    <span
                      key={t.id}
                      className={`h-2 w-2 rounded-full border-2 border-indigo ${t.done ? "bg-indigo" : ""} ${
                        inMonth ? "" : "opacity-50"
                      }`}
                    />
                  ))}
                </span>
              ) : null}

              <div className={`hidden w-full flex-col gap-0.5 sm:flex ${inMonth ? "" : "opacity-50"}`}>
                {cellTasks.slice(0, MAX_TASKS_IN_CELL).map((t) => (
                  <span
                    key={t.id}
                    className={`flex w-full items-center gap-1 text-[0.7rem] leading-snug sm:text-sm ${
                      t.done ? "line-through opacity-50" : ""
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full border-2 border-indigo ${
                        t.done ? "bg-indigo" : ""
                      }`}
                    />
                    <span className="truncate">{t.title}</span>
                  </span>
                ))}
                {cellTasks.length > MAX_TASKS_IN_CELL ? (
                  <span className="font-label text-[0.65rem] tracking-wide opacity-70">
                    +{cellTasks.length - MAX_TASKS_IN_CELL} more
                  </span>
                ) : null}
                {note ? (
                  <span className="line-clamp-2 w-full break-words text-[0.7rem] italic leading-snug opacity-80 sm:text-sm">
                    {note}
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* แผงของวันที่เลือก — อยู่ใต้ปฏิทิน: รายการงาน (กดเปิดรายละเอียด) + เพิ่มงาน + โน้ตของวัน */}
      <section
        ref={panelRef}
        aria-labelledby="day-heading"
        className="flex scroll-mt-4 flex-col gap-4 rounded-2xl border-2 border-indigo p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="day-heading" className="font-display text-4xl lowercase leading-tight">
            {formatDayWithYear(day)}
          </h2>
          <span className="font-label text-sm uppercase tracking-wide opacity-70">
            {formatDayFull(day)}
            {day === today ? ` · ${tr("cal.today")}` : ""}
          </span>
        </div>

        {dayTasks.length ? (
          <ul className="flex flex-col gap-2">
            {dayTasks.map((t) => (
              <li
                key={t.id}
                className={`flex items-center gap-3 rounded-xl border-l-[6px] bg-cream-dark px-4 py-3 ${
                  t.priority < 4 ? "border-indigo" : "border-indigo/40"
                }`}
              >
                <TaskCheckbox task={t} onToggle={() => completeTask(t, today)} />
                <button
                  type="button"
                  onClick={() => setOpenTaskId(t.id)}
                  aria-label={tr("cal.openTask", { title: t.title })}
                  className="flex min-w-0 flex-1 flex-col gap-1 py-0.5 text-left"
                >
                  <span className={`break-words text-lg leading-snug ${t.done ? "line-through opacity-50" : ""}`}>
                    {t.title}
                  </span>
                  <TaskMeta task={t} today={today} tomorrow={tomorrow} showDue={false} />
                </button>
                <PriorityFlag priority={t.priority} className="h-6 w-6 shrink-0" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-2 opacity-60">{tr("cal.dayEmpty")}</p>
        )}

        <form onSubmit={addTaskForDay} className="flex gap-2">
          <input
            value={taskDraft}
            onChange={(e) => setTaskDraft(e.target.value)}
            placeholder={tr("cal.addTaskPlaceholder")}
            aria-label={tr("cal.addTaskAria")}
            className="min-w-0 flex-1 rounded-lg border-2 border-indigo bg-transparent px-3 py-2.5 text-base outline-none placeholder:text-indigo/50 focus:bg-cream-dark"
          />
          <button
            type="submit"
            disabled={!taskDraft.trim()}
            className="rounded-full bg-indigo px-5 text-base font-medium text-cream transition-opacity hover:opacity-85 disabled:opacity-30"
          >
            {tr("cal.add")}
          </button>
        </form>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{tr("cal.noteHeading")}</span>
          <textarea
            value={dayNote}
            onChange={(e) => setDayNote(e.target.value)}
            rows={3}
            placeholder={tr("cal.notePlaceholder")}
            aria-label={tr("cal.noteAria")}
            className="w-full resize-y rounded-lg border-2 border-indigo bg-transparent p-3 outline-none placeholder:text-indigo/50 focus:bg-cream-dark"
          />
        </label>
      </section>

      {/* Notes ท้ายหน้า เหมือนในแบบ: 3 บรรทัดเส้นประ */}
      <div className="flex flex-col gap-1 pt-2">
        <span className="font-label text-sm italic tracking-wide">{tr("cal.notes")}</span>
        {Array.from({ length: NOTE_LINES }, (_, i) => (
          <input
            key={i}
            type="text"
            value={monthNotes[i] ?? ""}
            onChange={(e) => setMonthLine(i, e.target.value)}
            aria-label={tr("cal.monthNoteLine", { n: i + 1 })}
            className="h-9 w-full border-b-2 border-dashed border-indigo/60 bg-transparent px-1 outline-none focus:border-indigo"
          />
        ))}
      </div>

      {openTaskId ? (
        <TaskDetail key={openTaskId} userKey={userKey} taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
      ) : null}
    </section>
  );
}

function NavButton({
  children,
  label,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="rounded-full border-2 border-indigo px-4 py-1.5 transition-colors hover:bg-indigo hover:text-cream disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-indigo"
    >
      {children}
    </button>
  );
}

export function CalendarSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6" aria-busy="true">
      <div className="mx-auto h-24 w-2/3 animate-pulse rounded-xl bg-indigo/10 sm:h-36" />
      <div className="h-[28rem] animate-pulse rounded-lg bg-indigo/10 sm:h-[40rem]" />
    </div>
  );
}
