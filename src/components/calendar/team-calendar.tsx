"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Calendar as CalendarIcon, Check, Clock, Palette, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createPoint, deletePoint, setPointDone, updatePoint } from "@/app/calendar/actions";
import { MonthPlan } from "@/components/calendar/month-plan";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActionButton } from "@/components/zform";
import { useAction } from "@/hooks/use-action";
import { useCalendar, useWork } from "@/hooks/use-work";
import {
  encodePointTitle,
  GOAL_COLOR_KEYS,
  GOAL_COLORS,
  GOAL_TINTS,
  monthCells,
  monthOf,
  parsePointTitle,
  type Checkpoint,
  type GoalColor,
  type PointKind,
} from "@/lib/calendar";
import { formatDayWithYear, pad, parseKey } from "@/lib/date";
import { qk } from "@/lib/queries";
import { CAL, STATUS } from "@/lib/th";
import { showToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { STATUS_TONE, todayKey, type TeamTask } from "@/lib/work";

type Open = { kind: "day"; date: string } | { kind: "edit"; id: string } | null;

function formatThaiFullDate(key: string): string {
  const d = parseKey(key);
  return new Intl.DateTimeFormat("th-TH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** ฟอร์มเพิ่ม/แก้ไขกิจกรรมและงานสไตล์ Google Calendar (มีชื่อ, ประเภท, เวลา, แผนใหญ่, สีไฮไลท์) */
function CalendarEventForm({
  teamId,
  initialDate,
  monthTopics,
  editing,
  onSaved,
}: {
  teamId: string;
  initialDate: string;
  monthTopics: string[];
  editing?: {
    id: string;
    date: string;
    title: string;
    goalName: string;
    color: GoalColor;
  };
  onSaved: () => void;
}) {
  const qc = useQueryClient();
  const parsed = editing ? parsePointTitle(editing.title) : null;

  const [title, setTitle] = useState(parsed?.text ?? "");
  const [kind, setKind] = useState<PointKind>(parsed?.kind ?? "event");
  const [date, setDate] = useState(editing?.date ?? initialDate);
  const [hasTime, setHasTime] = useState(Boolean(parsed?.startTime));
  const [startTime, setStartTime] = useState(parsed?.startTime || "09:00");
  const [endTime, setEndTime] = useState(parsed?.endTime || "10:00");
  const [goalName, setGoalName] = useState(
    editing ? (editing.goalName === "งานย่อยทั่วไป" ? "" : editing.goalName) : (monthTopics[0] ?? ""),
  );
  const [color, setColor] = useState<GoalColor>(editing?.color ?? "blue");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    if (hasTime && kind === "event" && startTime && endTime && endTime <= startTime) {
      setError("เวลาสิ้นสุดต้องมากกว่าเวลาเริ่ม");
      return;
    }
    setSaving(true);
    setError(null);

    const encoded = encodePointTitle({
      kind,
      startTime: hasTime ? startTime : "",
      endTime: hasTime && kind === "event" ? endTime : "",
      text: title,
    });

    const fd = new FormData();
    if (editing) fd.set("id", editing.id);
    fd.set("teamId", teamId);
    fd.set("title", encoded);
    fd.set("date", date);
    fd.set("goalName", goalName);
    fd.set("color", color);

    try {
      const res = editing ? await updatePoint({}, fd) : await createPoint({}, fd);
      if (res.error) {
        setError(res.error);
        return;
      }

      await qc.invalidateQueries({ queryKey: qk.calendar });
      showToast({ text: editing ? "บันทึกการแก้ไขแล้ว" : "เพิ่มลงปฏิทินแล้ว" });
      if (!editing) {
        setTitle("");
      }
      onSaved();
    } catch {
      setError("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {/* ช่องกรอกชื่อแบบเส้นใต้สไตล์ Google Calendar */}
      <input
        type="text"
        required
        maxLength={95}
        autoFocus={!editing}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="เพิ่มชื่อและเวลา"
        aria-label="เพิ่มชื่อและเวลา"
        className="w-full border-b-2 border-line bg-transparent pb-2 text-[22px] font-semibold text-ink outline-none transition-colors placeholder:text-ink-3 focus:border-brand focus-visible:outline-none"
      />

      {/* สลับประเภท: กิจกรรม / งาน */}
      <div className="flex items-center gap-2" role="radiogroup" aria-label="ประเภท">
        {(
          [
            ["event", "กิจกรรม"],
            ["task", "งาน"],
          ] as const
        ).map(([val, label]) => {
          const active = kind === val;
          return (
            <button
              key={val}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setKind(val)}
              className={cn(
                "cursor-pointer rounded-xl px-4 py-1.5 text-sm font-semibold transition-colors",
                active ? "bg-brand-soft text-brand" : "text-ink-2 hover:bg-subtle",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* แถววันที่ + ปุ่มเพิ่มเวลา */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-app/60 p-3.5">
        <div className="flex items-center gap-3">
          <Clock aria-hidden="true" className="size-4 shrink-0 text-ink-2" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{formatThaiFullDate(date)}</p>
            {editing ? (
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="เปลี่ยนวันที่"
                className="mt-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink outline-none focus:border-brand"
              />
            ) : null}
          </div>
          {!hasTime ? (
            <button
              type="button"
              onClick={() => setHasTime(true)}
              className="shrink-0 cursor-pointer rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:border-brand hover:text-brand"
            >
              เพิ่มเวลา
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setHasTime(false)}
              className="shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium text-ink-2 hover:bg-subtle"
            >
              ทั้งวัน
            </button>
          )}
        </div>

        {hasTime ? (
          <div className="flex flex-wrap items-center gap-2 pl-7">
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              aria-label="เวลาเริ่ม"
              className="h-9 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink outline-none focus:border-brand"
            />
            {kind === "event" ? (
              <>
                <span className="text-xs font-medium text-ink-2">ถึง</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  aria-label="เวลาสิ้นสุด"
                  className="h-9 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink outline-none focus:border-brand"
                />
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* แถวผูกกับแผนใหญ่ของเดือน */}
      <div className="flex items-center gap-3 px-1">
        <CalendarIcon aria-hidden="true" className="size-4 shrink-0 text-ink-2" />
        <select
          value={goalName}
          onChange={(e) => setGoalName(e.target.value)}
          aria-label="ผูกกับแผนใหญ่ของเดือน"
          className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm font-medium text-ink outline-none transition focus:border-brand"
        >
          <option value="">งานย่อยทั่วไป (ไม่ผูกแผนใหญ่)</option>
          {monthTopics.map((t) => (
            <option key={t} value={t.slice(0, 120)}>
              แผนใหญ่: {t}
            </option>
          ))}
        </select>
      </div>

      {/* แถวเลือกสีไฮไลท์สไตล์ Google Calendar */}
      <div className="flex items-center gap-3 px-1">
        <Palette aria-hidden="true" className="size-4 shrink-0 text-ink-2" />
        <div role="radiogroup" aria-label="สีไฮไลท์" className="flex flex-wrap items-center gap-2.5">
          {GOAL_COLOR_KEYS.map((k) => {
            const active = color === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={CAL.colors[k]}
                title={CAL.colors[k]}
                onClick={() => setColor(k)}
                style={{ background: GOAL_COLORS[k] }}
                className={cn(
                  "flex size-7 cursor-pointer items-center justify-center rounded-full text-white transition-transform hover:scale-110",
                  active && "ring-2 ring-offset-2 ring-offset-surface",
                )}
              >
                {active ? <Check className="size-4 stroke-[3]" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2 text-xs font-semibold text-danger">
          {error}
        </p>
      ) : null}

      {/* ปุ่มบันทึกล่างขวา */}
      <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
        <button
          type="submit"
          disabled={saving || !title.trim()}
          style={{ background: GOAL_COLORS[color] }}
          className="cursor-pointer rounded-full px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {saving ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}

export function TeamCalendar() {
  const { ready, teamId, goals, points, topics } = useCalendar();
  const { tasks, projects, names } = useWork();
  const today = todayKey();
  // งานที่มีวันกำหนดของทีมนี้ แสดงคู่กับรายการปฏิทิน
  const teamProjects = new Set(projects.filter((p) => p.team_id === teamId).map((p) => p.id));
  const tasksByDay = new Map<string, TeamTask[]>();
  for (const t of tasks) {
    if (t.due_date && teamProjects.has(t.project_id)) tasksByDay.set(t.due_date, [...(tasksByDay.get(t.due_date) ?? []), t]);
  }
  const [view, setView] = useState(() => monthOf(today));
  const [open, setOpen] = useState<Open>(null);

  const problem = !ready ? CAL.notReady : !teamId ? CAL.noTeam : null;

  const goalMap = new Map(goals.map((g) => [g.id, g]));
  const byDay = new Map<string, Checkpoint[]>();
  for (const p of points) byDay.set(p.due_date, [...(byDay.get(p.due_date) ?? []), p]);
  const isLate = (p: Checkpoint) => !p.done_at && p.due_date < today;
  const shift = (n: number) =>
    setView(({ year, month }) => {
      const d = new Date(year, month + n, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  const close = () => setOpen(null);
  const removePoint = useAction(deletePoint, {
    success: "ลบรายการแล้ว",
    onDone: close,
  });
  const monthKey = `${view.year}-${pad(view.month + 1)}-01`;

  const monthTopics = (topics ?? []).filter((t) => t.month === monthKey);
  const monthTopicTitles = monthTopics.map((t) => t.title);
  const editingPoint = open?.kind === "edit" ? points.find((p) => p.id === open.id) : undefined;
  const dayPoints = open?.kind === "day" ? (byDay.get(open.date) ?? []) : [];
  const dayTasks = open?.kind === "day" ? (tasksByDay.get(open.date) ?? []) : [];

  return (
    <div className="flex flex-col gap-6">
      {problem ? (
        <p role="alert" className="rounded-2xl bg-pending-soft p-4 text-sm font-semibold text-pending">{problem}</p>
      ) : null}
      {problem || !teamId ? null : topics ? (
        <MonthPlan key={monthKey} teamId={teamId} month={monthKey} label={`${CAL.months[view.month]} ${view.year}`} topics={monthTopics} />
      ) : (
        <p role="alert" className="rounded-2xl bg-pending-soft p-4 text-sm font-semibold text-pending">{CAL.planNotReady}</p>
      )}

      <section aria-label={CAL.title} className="ui-fade-up rounded-2xl border border-line bg-surface p-2 shadow-xs sm:p-4" style={{ animationDelay: "60ms" }}>
        <div className="mb-3 flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" aria-label={CAL.prev} onClick={() => shift(-1)} className="transition-transform active:scale-95">‹</Button>
          <h2 key={monthKey} className="ui-pop-in min-w-36 text-center text-lg font-bold" aria-live="polite">
            {CAL.months[view.month]} {view.year}
          </h2>
          <Button type="button" variant="outline" size="sm" aria-label={CAL.next} onClick={() => shift(1)} className="transition-transform active:scale-95">›</Button>
          <Button type="button" variant="ghost" size="sm" className="ml-auto transition-transform active:scale-95" onClick={() => setView(monthOf(today))}>{CAL.today}</Button>
        </div>

        <div className="grid grid-cols-7 text-center text-xs font-semibold text-ink-2">
          {CAL.weekdays.map((d) => <span key={d} className="py-1">{d}</span>)}
        </div>

        <div key={monthKey} className="ui-pop-in grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line">
          {monthCells(view.year, view.month).map((key) => {
            const list = byDay.get(key) ?? [];
            const due = tasksByDay.get(key) ?? [];
            const texts = [...list.map((p) => parsePointTitle(p.title).text), ...due.map((t) => `${CAL.dueTask} ${t.title}`)];
            // ช่องหนึ่งแสดงได้ 3 บรรทัด รายการปฏิทินก่อน แล้วต่อด้วยงาน
            const shownTasks = due.slice(0, Math.max(0, 3 - list.length));
            const hidden = list.length + due.length - Math.min(list.length, 3) - shownTasks.length;
            const inMonth = parseKey(key).getMonth() === view.month;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setOpen({ kind: "day", date: key })}
                disabled={Boolean(problem)}
                aria-label={`${formatDayWithYear(key)}${texts.length ? `: ${texts.join(", ")}` : ""}`}
                className={cn(
                  "flex min-h-16 min-w-0 cursor-pointer flex-col items-stretch justify-start gap-1 p-1 text-left transition-colors hover:bg-brand-soft/60 disabled:cursor-default sm:min-h-28 sm:p-1.5",
                  inMonth ? "bg-surface" : "bg-subtle text-ink-3",
                )}
              >
                <span className={cn("flex size-6 items-center justify-center rounded-full text-xs font-semibold", key === today && "bg-brand text-on-brand")}>
                  {parseKey(key).getDate()}
                </span>

                {list.slice(0, 3).map((p) => {
                  const g = goalMap.get(p.goal_id);
                  const cKey: GoalColor = g?.color ?? "blue";
                  const parsed = parsePointTitle(p.title);
                  const isEvent = parsed.kind === "event";
                  return (
                    <span
                      key={p.id}
                      style={
                        isEvent
                          ? { background: GOAL_COLORS[cKey], color: "#ffffff" }
                          : { background: GOAL_TINTS[cKey], borderLeftColor: GOAL_COLORS[cKey], color: "#151c22" }
                      }
                      className={cn(
                        "truncate rounded-md px-1.5 text-[11px] font-medium leading-5",
                        !isEvent && "border-l-[3px]",
                        p.done_at && "line-through opacity-50",
                      )}
                    >
                      {parsed.startTime ? <strong className="mr-1 font-bold">{parsed.startTime}</strong> : null}
                      {parsed.text}
                    </span>
                  );
                })}
                {shownTasks.map((t) => (
                  <span key={t.id} className={cn("flex min-w-0 items-center gap-1 rounded-md border border-line bg-subtle px-1 text-[11px] font-medium leading-5 text-ink", t.status === "done" && "line-through opacity-50")}>
                    <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", STATUS_TONE[t.status].rail)} />
                    <span className="truncate">{t.title}</span>
                  </span>
                ))}
                {hidden > 0 ? <span className="px-1 text-[11px] font-medium text-ink-2">+{hidden}</span> : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* หน้าต่างสไตล์ Google Calendar */}
      <Dialog open={open !== null} onOpenChange={(v) => !v && close()}>
        <DialogContent
          showCloseButton={false}
          className="w-[94vw] gap-0 overflow-hidden rounded-[26px] border-line bg-surface p-0 text-ink shadow-2xl sm:max-w-[500px]"
        >
          <div className="profile-scroll max-h-[90dvh] overflow-y-auto p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {editingPoint ? (
                  <button
                    type="button"
                    onClick={() => setOpen({ kind: "day", date: editingPoint.due_date })}
                    className="inline-flex h-9 cursor-pointer items-center rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink-2 transition hover:border-brand hover:text-brand focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    ← กลับ
                  </button>
                ) : null}
                <DialogHeader className="text-left">
                  <DialogTitle className="text-base font-bold text-ink-2">
                    {open?.kind === "edit" ? "แก้ไขรายการ" : formatDayWithYear(open?.date ?? today)}
                  </DialogTitle>
                  <DialogDescription className="sr-only">{CAL.subtitle}</DialogDescription>
                </DialogHeader>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="ปิดหน้าต่าง"
                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink transition hover:bg-ink hover:text-surface focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
              >
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            {open?.kind === "day" && teamId ? (
              <div className="flex flex-col gap-5">
                {/* แสดงรายการที่มีอยู่แล้วในวันนี้ก่อน เพื่อให้เห็นภาพรวมทันที */}
                {dayPoints.length ? (
                  <div className="flex flex-col gap-2 border-b border-line pb-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-ink-2">
                      รายการในวันนี้ ({dayPoints.length})
                    </p>
                    <ul className="flex flex-col gap-1.5">
                      {dayPoints.map((p) => {
                        const g = goalMap.get(p.goal_id);
                        const cKey: GoalColor = g?.color ?? "blue";
                        const parsed = parsePointTitle(p.title);
                        const timeText = parsed.startTime
                          ? parsed.endTime
                            ? `${parsed.startTime}–${parsed.endTime}`
                            : parsed.startTime
                          : "ทั้งวัน";
                        return (
                          <li
                            key={p.id}
                            className="flex items-center gap-2.5 rounded-xl border border-line bg-app/50 px-3 py-2"
                          >
                            <ActionButton
                              action={setPointDone}
                              values={{ id: p.id, done: !p.done_at }}
                              variant="outline"
                              size="sm"
                              pressed={Boolean(p.done_at)}
                              label={`${CAL.done}: ${parsed.text}`}
                              className={cn(
                                "size-9 shrink-0 rounded-full p-0",
                                p.done_at && "border-done bg-done-soft text-done",
                              )}
                            >
                              {p.done_at ? "✓" : ""}
                            </ActionButton>
                            <span
                              aria-hidden="true"
                              className="size-3 shrink-0 rounded-full"
                              style={{ background: GOAL_COLORS[cKey] }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className={cn("truncate text-sm font-semibold", p.done_at && "text-ink-3 line-through")}>
                                {parsed.text}
                              </p>
                              <p className={cn("text-xs text-ink-2", isLate(p) && "font-semibold text-danger")}>
                                {timeText}
                                {g?.name && g.name !== "งานย่อยทั่วไป" ? ` · ${g.name}` : ""}
                                {isLate(p) ? ` · ${CAL.overdue}` : ""}
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setOpen({ kind: "edit", id: p.id })}
                            >
                              {CAL.edit}
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}

                {dayTasks.length ? (
                  <div className="flex flex-col gap-1.5 border-b border-line pb-4">
                    <p className="text-xs font-bold tracking-wide text-ink-2">{CAL.dueTasks(dayTasks.length)}</p>
                    <ul className="flex flex-col gap-1.5">
                      {dayTasks.map((t) => (
                        <li key={t.id}>
                          <Link href={`/task/${t.id}`} onClick={close} className="flex min-h-11 items-center gap-2.5 rounded-xl border border-line bg-app/50 px-3 py-2 hover:bg-brand-soft">
                            <span aria-hidden="true" className={cn("size-3 shrink-0 rounded-full", STATUS_TONE[t.status].rail)} />
                            <span className="min-w-0 flex-1">
                              <span className={cn("block truncate text-sm font-semibold", t.status === "done" && "text-ink-3 line-through")}>{t.title}</span>
                              <span className="block text-xs text-ink-2">
                                {STATUS[t.status]}
                                {t.owner_id ? ` · ${names[t.owner_id] ?? ""}` : ""}
                                {t.due_time ? ` · ${t.due_time.slice(0, 5)}` : ""}
                              </span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {/* ฟอร์มเพิ่มกิจกรรม / งานสไตล์ Google Calendar */}
                <CalendarEventForm
                  key={open.date}
                  teamId={teamId}
                  initialDate={open.date}
                  monthTopics={monthTopicTitles}
                  onSaved={() => {}}
                />
              </div>
            ) : null}

            {editingPoint && teamId ? (
              <div className="flex flex-col gap-4">
                <CalendarEventForm
                  key={editingPoint.id}
                  teamId={teamId}
                  initialDate={editingPoint.due_date}
                  monthTopics={monthTopicTitles}
                  editing={{
                    id: editingPoint.id,
                    date: editingPoint.due_date,
                    title: editingPoint.title,
                    goalName: goalMap.get(editingPoint.goal_id)?.name ?? "",
                    color: goalMap.get(editingPoint.goal_id)?.color ?? "blue",
                  }}
                  onSaved={close}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={removePoint.isPending}
                  onClick={() => {
                    const label = parsePointTitle(editingPoint.title).text;
                    if (window.confirm(`ลบรายการ "${label}"? กู้คืนไม่ได้`)) {
                      removePoint.mutate({ id: editingPoint.id });
                    }
                  }}
                  className="w-full text-danger hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="mr-1.5 size-4" aria-hidden="true" />
                  {removePoint.isPending ? "กำลังลบ..." : "ลบรายการนี้"}
                </Button>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
