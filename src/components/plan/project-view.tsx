"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Check, FolderPlus, GripHorizontal, Pencil, Send, Target, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  addMilestone,
  addProjectUpdate,
  addUpdateComment,
  convertMilestoneToProject,
  deleteMilestone,
  deleteProjectUpdate,
  editProjectUpdate,
  setMilestoneDone,
  setTaskMilestone,
} from "@/app/goals/actions";
import { ProjectBurnupChart, UpdateHealthBadge } from "@/components/plan/health-ui";
import { AddTask, patchPlan, PlanForm, PlanTaskRow, ProgressBar, StatusBadge, usePlan, type PlanFormTarget } from "@/components/plan/plan-ui";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui-classes";
import { useAction } from "@/hooks/use-action";
import { browserDb } from "@/hooks/use-work";
import { formatDayWithYear } from "@/lib/date";
import {
  buildTree,
  daysBetween,
  goalUpdateHealth,
  milestoneProgress,
  newId,
  projectBurnup,
  projectUpdateHealth,
  UPDATE_HEALTH_LABEL,
  type UpdateHealth,
} from "@/lib/plan";
import { fetchPlanEvents, type PlanData, type PlanTask, type Project, type ProjectUpdate } from "@/lib/plan-data";
import { FORMER, PLAN } from "@/lib/th";
import { cn } from "@/lib/utils";
import { addDaysKey, todayKey } from "@/lib/work";

const when = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(iso));

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function readSavedOrder(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function Milestones({ project, data, projectTasks }: { project: Project; data: PlanData; projectTasks: PlanTask[] }) {
  const [name, setName] = useState("");
  const [due, setDue] = useState("");
  const [viewMode, setViewMode] = useState<"steps" | "timeline">("steps");
  const storageKey = `plan-milestone-order:${project.id}`;
  const [order, setOrder] = useState<string[]>(() => readSavedOrder(storageKey));
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const today = todayKey();

  const rawList = data.milestones.filter((m) => m.project_id === project.id);
  const list = [...rawList].sort((a, b) => {
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    if (ia === -1 && ib === -1) return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  const reorder = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    const ids = list.map((m) => m.id);
    const fromIdx = ids.indexOf(fromId);
    const toIdx = ids.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setOrder(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const doneCount = list.filter((m) => m.done_at).length;
  const activeIndex = list.findIndex((m) => !m.done_at);
  const allDone = list.length > 0 && doneCount === list.length;

  const add = useAction(addMilestone, {
    optimistic: (qc, v) =>
      patchPlan(qc, (d) => ({
        ...d,
        milestones: [...d.milestones, { id: String(v.id), project_id: project.id, name: String(v.name), due_date: v.due ? String(v.due) : null, done_at: null }],
      })),
  });
  const tick = useAction(setMilestoneDone, {
    optimistic: (qc, v) =>
      patchPlan(qc, (d) => ({ ...d, milestones: d.milestones.map((m) => (m.id === v.id ? { ...m, done_at: v.done ? new Date().toISOString() : null } : m)) })),
  });
  const remove = useAction(deleteMilestone, {
    optimistic: (qc, v) => patchPlan(qc, (d) => ({ ...d, milestones: d.milestones.filter((m) => m.id !== v.id) })),
  });
  const convert = useAction(convertMilestoneToProject, {
    success: "แปลงหมุดหมายเป็นโปรเจกต์ใหม่แล้ว",
  });

  return (
    <section aria-label={PLAN.milestones} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg font-bold text-ink">{PLAN.milestones}</h2>
          {list.length > 0 ? (
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", allDone ? "bg-done-soft text-done" : "bg-brand-soft text-brand")}>
              {allDone ? `ครบทุกขั้นตอน (${list.length}/${list.length})` : `ขั้นตอน ${doneCount}/${list.length}`}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {list.length > 0 && viewMode === "steps" ? (
            <p className="hidden text-xs text-ink-3 sm:block">กดวงกลมเพื่อติ๊กผ่าน · ลากสลับลำดับได้</p>
          ) : null}
          <div role="tablist" aria-label="รูปแบบแผนงาน" className="inline-flex rounded-xl bg-subtle p-0.5 text-xs font-semibold">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "steps"}
              onClick={() => setViewMode("steps")}
              className={cn(
                "cursor-pointer rounded-lg px-2.5 py-1 transition",
                viewMode === "steps" ? "bg-brand text-on-brand shadow-2xs" : "text-ink-2 hover:text-ink",
              )}
            >
              ขั้นตอน
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "timeline"}
              onClick={() => setViewMode("timeline")}
              className={cn(
                "cursor-pointer rounded-lg px-2.5 py-1 transition",
                viewMode === "timeline" ? "bg-brand text-on-brand shadow-2xs" : "text-ink-2 hover:text-ink",
              )}
            >
              ไทม์ไลน์
            </button>
          </div>
        </div>
      </div>

      {viewMode === "timeline" ? (
        (() => {
          // รวมขั้นตอนแผนงาน + งานในโปรเจกต์ที่มีวันที่ มาแสดงเป็นแถบโรดแมปเรียบง่าย
          type TimelineRow = {
            id: string;
            label: string;
            kind: "step" | "task";
            start: string;
            end: string;
            done: boolean;
            late: boolean;
            onToggle?: () => void;
          };
          const items: TimelineRow[] = [];
          let prevEnd = project.created_at.slice(0, 10);
          for (const m of list) {
            const end = m.due_date ?? addDaysKey(prevEnd, 5);
            const start = prevEnd <= end ? prevEnd : end;
            const isDone = Boolean(m.done_at);
            items.push({
              id: `ms-${m.id}`,
              label: m.name,
              kind: "step",
              start,
              end,
              done: isDone,
              late: !isDone && Boolean(m.due_date && m.due_date < today),
              onToggle: () => tick.mutate({ id: m.id, done: !isDone }),
            });
            prevEnd = end;
          }
          for (const t of projectTasks) {
            const s = t.due_date ?? t.deadline;
            const e = t.deadline ?? t.due_date;
            if (!s || !e) continue;
            const start = s <= e ? s : e;
            const end = s <= e ? e : s;
            const isDone = Boolean(t.done_at);
            items.push({
              id: `task-${t.id}`,
              label: t.title,
              kind: "task",
              start,
              end,
              done: isDone,
              late: !isDone && end < today,
            });
          }

          if (!items.length) {
            return <p className="rounded-xl bg-app/60 p-4 text-sm text-ink-2">เพิ่มขั้นตอนแผนงานหรือกำหนดวันให้งาน เพื่อดูโรดแมปตามเวลา</p>;
          }

          let minD = items[0].start;
          let maxD = items[0].end;
          for (const it of items) {
            if (it.start < minD) minD = it.start;
            if (it.end > maxD) maxD = it.end;
          }
          if (today < minD) minD = today;
          if (today > maxD) maxD = today;
          const rangeStart = addDaysKey(minD, -2);
          const rangeEnd = addDaysKey(maxD, 4);
          const span = Math.max(7, daysBetween(rangeStart, rangeEnd));
          const pctOf = (d: string) => Math.max(0, Math.min(100, (daysBetween(rangeStart, d) / span) * 100));
          const todayPct = pctOf(today);

          return (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-line/80 bg-app/60 p-3.5 sm:p-4">
              {/* หัวช่วงวันที่แบบกระชับ */}
              <div className="flex items-center justify-between text-[11px] font-semibold text-ink-2">
                <span>{formatDayWithYear(rangeStart)}</span>
                <span className="inline-flex items-center gap-1.5 text-danger">
                  <span className="inline-block h-2.5 w-0.5 bg-danger" /> วันนี้ ({formatDayWithYear(today)})
                </span>
                <span>{formatDayWithYear(rangeEnd)}</span>
              </div>

              <div className="relative flex flex-col gap-2">
                {/* เส้นแนวตั้ง "วันนี้" */}
                <span
                  aria-hidden="true"
                  style={{ left: `calc(34% + ${todayPct * 0.66}%)` }}
                  className="pointer-events-none absolute top-0 bottom-0 z-10 hidden w-[2px] bg-danger/60 sm:block"
                />

                {items.map((it) => {
                  const left = pctOf(it.start);
                  const right = pctOf(it.end);
                  const width = Math.max(6, right - left);
                  return (
                    <div key={it.id} className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[34%_1fr] sm:gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        {it.onToggle ? (
                          <button
                            type="button"
                            onClick={it.onToggle}
                            aria-label={`ติ๊กผ่าน ${it.label}`}
                            className={cn(
                              "flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 text-[10px] transition",
                              it.done ? "border-done bg-done text-white" : "border-line bg-surface hover:border-brand",
                            )}
                          >
                            {it.done ? <Check className="size-3 stroke-[3]" /> : null}
                          </button>
                        ) : (
                          <span
                            aria-hidden="true"
                            className={cn("size-2.5 shrink-0 rounded-full", it.done ? "bg-done" : it.late ? "bg-danger" : "bg-brand/60")}
                          />
                        )}
                        <span className={cn("truncate text-xs font-semibold", it.done ? "text-ink-3 line-through" : "text-ink")}>
                          {it.label}
                        </span>
                        <span className="ml-auto shrink-0 rounded-full bg-surface px-1.5 py-0.5 text-[10px] text-ink-3">
                          {it.kind === "step" ? "แผน" : "งาน"}
                        </span>
                      </div>

                      <div className="relative h-7 rounded-lg bg-surface/90 ring-1 ring-line/60">
                        <div
                          style={{ left: `${left}%`, width: `${Math.min(100 - left, width)}%` }}
                          title={`${it.label}: ${formatDayWithYear(it.start)} – ${formatDayWithYear(it.end)}`}
                          className={cn(
                            "absolute top-1 bottom-1 flex items-center rounded-md px-2 text-[10px] font-bold text-white shadow-2xs transition-all",
                            it.done ? "bg-done" : it.late ? "bg-danger" : it.kind === "step" ? "bg-brand" : "bg-todo",
                          )}
                        >
                          <span className="truncate">{formatDayWithYear(it.end)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()
      ) : list.length ? (
        <div className="overflow-x-auto rounded-2xl border border-line/80 bg-app/70 px-3 py-5 sm:px-5">
          <ol className="flex min-w-max items-start justify-between">
            {list.map((m, index) => {
              const prog = milestoneProgress(m.id, projectTasks);
              const isDone = Boolean(m.done_at) || (prog.total > 0 && prog.done === prog.total);
              const isActive = index === activeIndex;
              const prevDone = index > 0 && Boolean(list[index - 1]?.done_at);
              const late = !isDone && m.due_date !== null && m.due_date < todayKey();
              const isDragging = draggingId === m.id;
              const isOver = overId === m.id && draggingId !== null && draggingId !== m.id;

              return (
                <li
                  key={m.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggingId(m.id);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/x-milestone-id", m.id);
                  }}
                  onDragOver={(e) => {
                    if (!draggingId) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (overId !== m.id) setOverId(m.id);
                  }}
                  onDragLeave={() => {
                    if (overId === m.id) setOverId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const fromId = draggingId || e.dataTransfer.getData("text/x-milestone-id");
                    if (fromId) reorder(fromId, m.id);
                    setDraggingId(null);
                    setOverId(null);
                  }}
                  onDragEnd={() => {
                    setDraggingId(null);
                    setOverId(null);
                  }}
                  className={cn(
                    "group relative flex min-w-[8rem] flex-1 cursor-grab flex-col items-center text-center transition-all duration-200 active:cursor-grabbing",
                    isDragging && "scale-95 opacity-45",
                    isOver && "rounded-xl bg-brand/8 ring-2 ring-brand/40",
                  )}
                >
                  <div className="relative flex w-full items-center justify-center">
                    <span
                      aria-hidden="true"
                      className={cn("h-[3px] flex-1 transition-colors duration-300", index === 0 ? "bg-transparent" : prevDone ? "bg-done" : "bg-line")}
                    />
                    <button
                      type="button"
                      aria-pressed={isDone}
                      aria-label={`ขั้นตอนที่ ${index + 1} ${m.name} (${PLAN.markDone})`}
                      onClick={() => tick.mutate({ id: m.id, done: !m.done_at })}
                      className={cn(
                        "relative z-10 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-sm font-bold transition-all duration-300 active:scale-95",
                        isDone
                          ? "bg-done text-white shadow-sm hover:brightness-95"
                          : isActive
                            ? "scale-110 bg-brand text-on-brand ring-[6px] ring-brand/20 shadow-md hover:brightness-110"
                            : "border-2 border-line bg-surface text-ink-3 hover:border-brand/50 hover:text-ink",
                      )}
                    >
                      {isDone ? <Check aria-hidden="true" className="size-5 stroke-[2.75]" /> : index + 1}
                    </button>
                    <span
                      aria-hidden="true"
                      className={cn("h-[3px] flex-1 transition-colors duration-300", index === list.length - 1 ? "bg-transparent" : isDone ? "bg-done" : "bg-line")}
                    />
                  </div>

                  <p
                    className={cn(
                      "mt-3 max-w-[9.5rem] px-2 break-words text-xs leading-snug sm:text-[13px]",
                      isDone ? "font-semibold text-done" : isActive ? "font-bold text-brand" : "font-medium text-ink-2",
                    )}
                  >
                    {m.name}
                  </p>

                  {/* ความคืบหน้าหมุดหมาย: แสดงเฉพาะเมื่อมีงานอย่างน้อย 1 งานผูกอยู่ */}
                  {prog.pct !== null ? (
                    <span className="mt-1 rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold text-brand shadow-2xs ring-1 ring-line">
                      {prog.done}/{prog.total} งาน · {prog.pct}%
                    </span>
                  ) : null}

                  {m.due_date ? (
                    <span className={cn("mt-0.5 px-2 text-[11px]", late ? "font-semibold text-danger" : "text-ink-3")}>
                      {formatDayWithYear(m.due_date)}
                    </span>
                  ) : null}

                  <div className="mt-1 flex items-center gap-1 opacity-60 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    <span aria-hidden="true" title="ลากเพื่อสลับลำดับ" className="inline-flex size-6 items-center justify-center text-ink-3">
                      <GripHorizontal className="size-3.5" />
                    </span>
                    <button
                      type="button"
                      title="แปลงเป็นโปรเจกต์ใหม่"
                      aria-label={`แปลง "${m.name}" เป็นโปรเจกต์ใหม่`}
                      onClick={() =>
                        window.confirm(`แปลงขั้นตอน "${m.name}" เป็นโปรเจกต์ใหม่? งานที่ผูกไว้จะย้ายตามไปด้วย`) &&
                        convert.mutate({ id: m.id, newProjectId: newId() })
                      }
                      className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-ink-3 hover:bg-brand-soft hover:text-brand"
                    >
                      <FolderPlus aria-hidden="true" className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${PLAN.deleteMilestone}: ${m.name}`}
                      onClick={() => window.confirm(PLAN.confirmMilestone(m.name)) && remove.mutate({ id: m.id })}
                      className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <p className="text-[15px] text-ink-2">{PLAN.noMilestones}</p>
      )}

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          add.mutate({ id: newId(), projectId: project.id, name: name.trim(), due });
          setName("");
          setDue("");
        }}
      >
        <input aria-label={PLAN.milestoneName} placeholder={PLAN.milestoneName} className={cn(inputClass, "min-w-48 flex-1")} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        <input aria-label={PLAN.due} type="date" className={cn(inputClass, "w-auto")} value={due} onChange={(e) => setDue(e.target.value)} />
        <Button type="submit" className="min-h-11" disabled={!name.trim()}>
          {PLAN.addMilestone}
        </Button>
      </form>
    </section>
  );
}

const PICKABLE_HEALTHS: ("on_track" | "at_risk" | "off_track")[] = ["on_track", "at_risk", "off_track"];

function Updates({
  project,
  data,
  projectTasks,
  today,
}: {
  project: Project;
  data: PlanData;
  projectTasks: PlanTask[];
  today: string;
}) {
  const [body, setBody] = useState("");
  const [health, setHealth] = useState<"on_track" | "at_risk" | "off_track">("on_track");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [editHealth, setEditHealth] = useState<"on_track" | "at_risk" | "off_track">("on_track");
  const [replies, setReplies] = useState<Record<string, string>>({});

  const events = useQuery({
    queryKey: ["planEvents", project.id],
    queryFn: () => fetchPlanEvents(browserDb(), project.id),
    staleTime: 30_000,
  });

  const nameOf = (id: string | null) => data.members.find((m) => m.id === id)?.name ?? FORMER;
  const list = data.updates.filter((u) => u.project_id === project.id);
  const milestones = data.milestones.filter((m) => m.project_id === project.id);
  const doneCount = projectTasks.filter((t) => Boolean(t.done_at)).length;
  const burnup = projectBurnup(projectTasks, project.created_at, today);
  const recentMetaChanges = (events.data ?? []).filter(
    (e) => e.entity === "projects" && e.action === "updated" && ("target_date" in e.changes || "owner_id" in e.changes),
  );

  const post = useAction(addProjectUpdate, {
    success: "โพสต์อัปเดตโปรเจกต์แล้ว",
    optimistic: (qc, v) =>
      patchPlan(qc, (d) => ({
        ...d,
        updates: [
          {
            id: String(v.id),
            project_id: project.id,
            body: String(v.body),
            health: (v.health as "on_track" | "at_risk" | "off_track") ?? "on_track",
            created_by: d.me,
            created_at: new Date().toISOString(),
            comments: [],
          },
          ...d.updates,
        ],
      })),
  });

  const saveEdit = useAction(editProjectUpdate, {
    success: "แก้ไขอัปเดตแล้ว",
    onDone: () => setEditingId(null),
    optimistic: (qc, v) =>
      patchPlan(qc, (d) => ({
        ...d,
        updates: d.updates.map((u) =>
          u.id === v.id ? { ...u, body: String(v.body), health: v.health as "on_track" | "at_risk" | "off_track" } : u,
        ),
      })),
  });

  const removeUpdate = useAction(deleteProjectUpdate, {
    success: "ลบอัปเดตแล้ว",
    optimistic: (qc, v) => patchPlan(qc, (d) => ({ ...d, updates: d.updates.filter((u) => u.id !== v.id) })),
  });

  const reply = useAction(addUpdateComment);

  const startEdit = (u: ProjectUpdate) => {
    setEditingId(u.id);
    setEditBody(u.body);
    setEditHealth(u.health ?? "on_track");
  };

  return (
    <Section title={PLAN.updates}>
      {/* ฟอร์มเขียนอัปเดต + เลือกสุขภาพ 3 ระดับ */}
      <form
        className="flex flex-col gap-3 rounded-2xl border border-line bg-app/50 p-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!body.trim()) return;
          post.mutate({ id: newId(), projectId: project.id, body: body.trim(), health });
          setBody("");
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-ink-2">สุขภาพโปรเจกต์:</span>
          {PICKABLE_HEALTHS.map((h) => {
            const active = health === h;
            return (
              <button
                key={h}
                type="button"
                aria-pressed={active}
                onClick={() => setHealth(h)}
                className={cn(
                  "cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition active:scale-95",
                  active
                    ? h === "on_track"
                      ? "border-done bg-done text-white"
                      : h === "at_risk"
                        ? "border-amber-500 bg-amber-500 text-white"
                        : "border-danger bg-danger text-white"
                    : "border-line bg-surface text-ink-2 hover:border-brand/50",
                )}
              >
                {UPDATE_HEALTH_LABEL[h]}
              </button>
            );
          })}
        </div>

        <textarea
          aria-label={PLAN.writeUpdate}
          placeholder="สรุปความคืบหน้า สิ่งที่ทำเสร็จ ปัญหาที่ติดขัด หรือแผนถัดไป..."
          rows={3}
          maxLength={2000}
          className={cn(inputClass, "bg-surface py-2")}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setBody((b) => `${b}${b && !b.endsWith("\n") ? "\n" : ""}- `)}
              className="cursor-pointer rounded-lg border border-line bg-surface px-2 py-1 font-semibold text-ink-2 hover:text-ink"
            >
              • หัวข้อย่อย
            </button>
            <button
              type="button"
              onClick={() => setBody((b) => `${b}**เน้นข้อความ**`)}
              className="cursor-pointer rounded-lg border border-line bg-surface px-2 py-1 font-bold text-ink-2 hover:text-ink"
            >
              B ตัวหนา
            </button>
          </div>
          <Button type="submit" className="min-h-10" disabled={!body.trim() || post.isPending}>
            <Send aria-hidden="true" className="size-3.5" />
            {PLAN.postUpdate}
          </Button>
        </div>
      </form>

      {/* รายงานความคืบหน้าอัตโนมัติใต้อัปเดต */}
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-ink">รายงานความคืบหน้าอัตโนมัติ</h3>
          <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand">
            งานเสร็จ {doneCount}/{projectTasks.length} งาน
          </span>
        </div>

        {milestones.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {milestones.map((m) => {
              const p = milestoneProgress(m.id, projectTasks);
              return (
                <div key={m.id} className="flex items-center gap-2 rounded-xl border border-line bg-app/50 px-2.5 py-1.5 text-xs">
                  <span className="font-semibold text-ink">{m.name}</span>
                  <span className="font-bold text-brand">
                    {p.pct !== null ? `${p.done}/${p.total} (${p.pct}%)` : m.done_at ? "ผ่านแล้ว" : "ยังไม่ผูกงาน"}
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}

        <ProjectBurnupChart points={burnup.points} projectedDate={burnup.projectedDate} compact />

        {recentMetaChanges.length > 0 ? (
          <div className="flex flex-col gap-1 text-xs text-ink-2">
            <p className="font-semibold text-ink">การเปลี่ยนวันเป้าหมาย / เจ้าของล่าสุด</p>
            {recentMetaChanges.slice(0, 3).map((e) => (
              <p key={e.id}>
                • {nameOf(e.actor_id)} แก้ไข{" "}
                {Object.keys(e.changes)
                  .map((k) => PLAN.fields[k] ?? k)
                  .join(", ")}{" "}
                · {when(e.created_at)}
              </p>
            ))}
          </div>
        ) : null}
      </div>

      {/* ประวัติอัปเดตเรียงตามเวลา */}
      {list.length ? (
        <ol className="flex flex-col gap-4 border-l-2 border-line pl-4">
          {list.map((u) => {
            const isMine = u.created_by === data.me;
            const isEditing = editingId === u.id;
            return (
              <li key={u.id} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
                  <UpdateHealthBadge health={(u.health ?? "on_track") as UpdateHealth} interactive={false} />
                  <span className="font-semibold text-ink">{nameOf(u.created_by)}</span>
                  <span>· {when(u.created_at)}</span>
                  {isMine && !isEditing ? (
                    <span className="ml-auto flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(u)}
                        className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-ink-2 hover:bg-subtle hover:text-ink"
                      >
                        แก้
                      </button>
                      <button
                        type="button"
                        onClick={() => window.confirm("ลบอัปเดตนี้ถาวร?") && removeUpdate.mutate({ id: u.id })}
                        className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-danger hover:bg-danger-soft"
                      >
                        ลบ
                      </button>
                    </span>
                  ) : null}
                </div>

                {isEditing ? (
                  <form
                    className="flex flex-col gap-2 rounded-xl border border-line bg-app/50 p-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!editBody.trim()) return;
                      saveEdit.mutate({ id: u.id, body: editBody.trim(), health: editHealth });
                    }}
                  >
                    <div className="flex flex-wrap gap-1.5">
                      {PICKABLE_HEALTHS.map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setEditHealth(h)}
                          className={cn(
                            "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-bold",
                            editHealth === h ? "border-brand bg-brand text-on-brand" : "border-line bg-surface text-ink-2",
                          )}
                        >
                          {UPDATE_HEALTH_LABEL[h]}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={3}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className={cn(inputClass, "bg-surface py-2 text-sm")}
                    />
                    <div className="flex justify-end gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}>
                        ยกเลิก
                      </Button>
                      <Button type="submit" size="sm" disabled={!editBody.trim() || saveEdit.isPending}>
                        บันทึก
                      </Button>
                    </div>
                  </form>
                ) : (
                  <p className="whitespace-pre-wrap break-words text-[15px]">{u.body}</p>
                )}

                {u.comments.map((c) => (
                  <p key={c.id} className="rounded-xl bg-subtle px-3 py-2 text-[15px]">
                    <span className="font-semibold">{nameOf(c.created_by)}</span> {c.body}
                  </p>
                ))}
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const text = replies[u.id]?.trim();
                    if (!text) return;
                    reply.mutate({ id: u.id, body: text });
                    setReplies((r) => ({ ...r, [u.id]: "" }));
                  }}
                >
                  <input
                    aria-label={PLAN.comment}
                    placeholder={PLAN.comment}
                    className={inputClass}
                    maxLength={2000}
                    value={replies[u.id] ?? ""}
                    onChange={(e) => setReplies((r) => ({ ...r, [u.id]: e.target.value }))}
                  />
                  <Button type="submit" variant="outline" className="min-h-11" disabled={!replies[u.id]?.trim()}>
                    {PLAN.send}
                  </Button>
                </form>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-[15px] text-ink-2">{PLAN.noUpdates}</p>
      )}
    </Section>
  );
}

function History({ projectId, data }: { projectId: string; data: PlanData }) {
  const events = useQuery({ queryKey: ["planEvents", projectId], queryFn: () => fetchPlanEvents(browserDb(), projectId), refetchInterval: 30_000 });
  const nameOf = (id: string | null) => data.members.find((m) => m.id === id)?.name ?? FORMER;
  return (
    <details className="rounded-2xl border border-line bg-surface">
      <summary className="min-h-11 cursor-pointer px-4 py-3 text-[15px] font-semibold">{PLAN.history}</summary>
      <ul className="flex flex-col gap-1 border-t border-line px-4 py-3">
        {events.data?.length ? (
          events.data.map((e) => (
            <li key={e.id} className="text-sm text-ink-2">
              <span className="font-semibold text-ink">{nameOf(e.actor_id)}</span> {PLAN.actions[e.action]}
              {PLAN.entities[e.entity] ?? e.entity}
              {e.action === "updated"
                ? ` (${Object.keys(e.changes).map((k) => PLAN.fields[k] ?? k).join(", ")})`
                : e.changes.name
                  ? ` "${String(e.changes.name)}"`
                  : ""}{" "}
              · {when(e.created_at)}
            </li>
          ))
        ) : (
          <li className="text-sm text-ink-2">{PLAN.noHistory}</li>
        )}
      </ul>
    </details>
  );
}

type ProjectTab = "overview" | "tasks" | "updates";

export function ProjectView({
  id,
  embedded,
}: {
  id: string;
  embedded?: {
    tasksSlot: ReactNode;
    todoStats: { done: number; total: number };
  };
}) {
  const data = usePlan();
  const [editing, setEditing] = useState<PlanFormTarget | null>(null);
  const [tab, setTab] = useState<ProjectTab>("overview");
  const linkMilestone = useAction(setTaskMilestone, {
    optimistic: (qc, v) =>
      patchPlan(qc, (d) => ({
        ...d,
        tasks: d.tasks.map((t) => (t.id === v.id ? { ...t, milestone_id: v.milestoneId ? String(v.milestoneId) : null } : t)),
      })),
  });

  const project = data.projects.find((p) => p.id === id && !p.archived);
  if (!data.ready) return <p role="alert" className="rounded-2xl bg-pending-soft p-4 text-[15px] font-semibold text-pending">{PLAN.notReady}</p>;
  if (!project)
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[15px] text-ink-2">{PLAN.notFound}</p>
        {!embedded ? (
          <Link href="/todo" className="font-semibold underline">
            {PLAN.back}
          </Link>
        ) : null}
      </div>
    );

  const today = todayKey();
  const tree = buildTree(data.goals, data.projects, data.tasks, today);
  const planStats = tree.projectStats(project.id);
  const displayStats = embedded ? { ...planStats, done: embedded.todoStats.done, total: embedded.todoStats.total } : planStats;
  const tasks = tree.tasksOf(project.id);
  const projectMilestones = data.milestones.filter((m) => m.project_id === project.id);
  const healthInfo = projectUpdateHealth(project, data.updates, today);
  const owner = data.members.find((m) => m.id === project.owner_id)?.name;
  const latestAuthor = healthInfo.latest ? data.members.find((m) => m.id === healthInfo.latest?.created_by)?.name : undefined;
  const goal = data.goals.find((g) => g.id === project.goal_id && !g.archived);
  const goalStats = goal ? tree.goalStats(goal.id) : null;
  const goalHealth = goal ? goalUpdateHealth(goal.id, data.projects, data.updates, today) : null;
  const liveProjects = data.projects.filter((p) => !p.archived);
  const burnup = projectBurnup(tasks, project.created_at, today);

  const tabs: { id: ProjectTab; label: string }[] = [
    { id: "overview", label: "ภาพรวม" },
    { id: "tasks", label: `งาน (${displayStats.total})` },
    { id: "updates", label: `อัปเดต (${data.updates.filter((u) => u.project_id === project.id).length})` },
  ];

  return (
    <div className="ui-fade-up flex flex-col gap-5">
      {!embedded ? (
        <Link href="/todo" className="min-h-11 self-start py-2 text-[15px] font-semibold text-ink-2 hover:text-ink">
          ← กลับไปหน้า To-do
        </Link>
      ) : null}

      {/* แจ้งเตือนเจ้าของโปรเจกต์เมื่อเลยกำหนดไม่มีอัปเดต */}
      {healthInfo.overdue ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-pending-soft px-4 py-3 text-sm text-pending"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
            <span>
              {project.owner_id === data.me
                ? `ถึงรอบอัปเดตโปรเจกต์ "${project.name}" แล้ว (ทุก ${project.update_every_days} วัน)`
                : `โปรเจกต์นี้ยังไม่มีอัปเดตในรอบ ${project.update_every_days} วันที่ผ่านมา`}
            </span>
          </div>
          <Button type="button" size="sm" onClick={() => setTab("updates")}>
            เขียนอัปเดต
          </Button>
        </div>
      ) : null}

      {/* หัวโปรเจกต์: เป้าหมาย + สุขภาพ + ปุ่มเขียนอัปเดต / แก้โปรเจกต์ */}
      <section aria-label={project.name} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        {goal && goalStats && goalHealth ? (
          <div className="flex flex-col gap-2 rounded-xl border border-line bg-app/55 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Target aria-hidden="true" className="size-4 shrink-0 text-brand" />
              <span className="text-xs font-bold uppercase tracking-wide text-ink-2">{PLAN.goal}</span>
              <button
                type="button"
                onClick={() => setEditing({ kind: "goal", item: goal })}
                className="min-w-0 flex-1 cursor-pointer truncate text-left text-sm font-bold text-ink hover:text-brand"
              >
                {goal.name}
              </button>
              <StatusBadge status={goal.status} />
              <UpdateHealthBadge health={goalHealth} interactive={false} />
            </div>
            <ProgressBar stats={goalStats} />
          </div>
        ) : null}

        <div className="flex flex-wrap items-start gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-2xl font-bold">{project.name}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" className="min-h-10" onClick={() => setTab("updates")}>
              <Send aria-hidden="true" className="size-4" />
              เขียนอัปเดต
            </Button>
            <Button type="button" variant="outline" className="min-h-10" onClick={() => setEditing({ kind: "project", item: project })}>
              <Pencil aria-hidden="true" className="size-4" />
              {PLAN.editProject}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={project.status} />
          <UpdateHealthBadge
            health={healthInfo.health}
            latest={healthInfo.latest}
            authorName={latestAuthor}
            overdue={healthInfo.overdue}
          />
          {owner ? <span className="text-sm text-ink-2">{PLAN.owner} {owner}</span> : null}
          {project.target_date ? <span className="text-sm text-ink-2">· {PLAN.targetDate} {formatDayWithYear(project.target_date)}</span> : null}
        </div>

        {project.description ? <p className="whitespace-pre-wrap break-words text-[15px]">{project.description}</p> : null}
        <ProgressBar stats={displayStats} />

        {/* แท็บ ภาพรวม / งาน / อัปเดต */}
        <div role="tablist" aria-label="มุมมองโปรเจกต์" className="mt-1 flex flex-wrap gap-1.5 border-t border-line pt-3">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={cn(
                  "cursor-pointer rounded-xl px-3.5 py-2 text-sm font-semibold transition active:scale-95",
                  active ? "bg-brand text-on-brand shadow-xs" : "text-ink-2 hover:bg-subtle hover:text-ink",
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* แท็บ ภาพรวม */}
      {tab === "overview" ? (
        <>
          <Milestones project={project} data={data} projectTasks={tasks} />
          {embedded ? embedded.tasksSlot : null}
          <section aria-label="กราฟโปรเจกต์" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <h2 className="text-lg font-bold">กราฟความคืบหน้าโปรเจกต์</h2>
            <ProjectBurnupChart points={burnup.points} projectedDate={burnup.projectedDate} />
          </section>
          <History projectId={project.id} data={data} />
        </>
      ) : null}

      {/* แท็บ งาน */}
      {tab === "tasks" ? (
        embedded ? (
          embedded.tasksSlot
        ) : (
          <Section title={`${PLAN.tasks} (${planStats.done}/${planStats.total})`}>
            {tasks.length ? (
              <ul className="divide-y divide-line">
                {tasks.map((t) => (
                  <li key={t.id} className="flex flex-col gap-1 py-1">
                    <PlanTaskRow task={t} projects={liveProjects} />
                    {projectMilestones.length > 0 ? (
                      <div className="flex items-center gap-2 pb-1 pl-10 text-xs text-ink-2">
                        <span>หมุดหมาย:</span>
                        <select
                          aria-label={`เลือกหมุดหมายของ ${t.title}`}
                          value={t.milestone_id ?? ""}
                          onChange={(e) => linkMilestone.mutate({ id: t.id, milestoneId: e.target.value })}
                          className="rounded-lg border border-line bg-surface px-2 py-1 text-xs font-medium text-ink"
                        >
                          <option value="">ไม่ผูกหมุดหมาย</option>
                          {projectMilestones.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[15px] text-ink-2">{PLAN.noTasks}</p>
            )}
            <AddTask data={data} projectId={project.id} />
          </Section>
        )
      ) : null}

      {/* แท็บ อัปเดต */}
      {tab === "updates" ? <Updates project={project} data={data} projectTasks={tasks} today={today} /> : null}

      {editing ? <PlanForm target={editing} data={data} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
