"use client";

import { useSuspenseQuery, type QueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, GripVertical, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { addProjectTask, archiveGoal, archiveProject, createGoal, createProject, moveTask, saveGoal, saveProject, setTaskBlocked } from "@/app/goals/actions";
import { addItem, setItemDone, setTodoDone } from "@/app/todo/actions";
import { PlanComments } from "@/components/plan/plan-comments";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { inputClass } from "@/components/ui-classes";
import { useAction, type Values } from "@/hooks/use-action";
import { browserDb } from "@/hooks/use-work";
import { formatDay } from "@/lib/date";
import { canNest, HEALTHS, newId, percent, STATUSES, type Health, type PlanStatus, type Stats } from "@/lib/plan";
import { fetchPlan, PLAN_KEY, type Goal, type PlanData, type PlanTask, type Project } from "@/lib/plan-data";
import { ACTION, PLAN } from "@/lib/th";
import { showToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { todayKey } from "@/lib/work";

export const usePlan = () => useSuspenseQuery({ queryKey: PLAN_KEY, queryFn: () => fetchPlan(browserDb()), refetchInterval: 30_000 }).data;

/** แก้ข้อมูลในแคชทันที (ก่อนเซิร์ฟเวอร์ตอบ) — useAction ย้อนกลับให้ถ้าไม่สำเร็จ */
export function patchPlan(qc: QueryClient, fn: (d: PlanData) => PlanData) {
  qc.setQueryData<PlanData>(PLAN_KEY, (d) => (d ? fn(d) : d));
}
const patchTask = (qc: QueryClient, id: unknown, patch: Partial<PlanTask>) =>
  patchPlan(qc, (d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
const orNull = (v: Values[string]) => (v ? String(v) : null);

export const DRAG_TYPE = "text/x-plan-task";

/* ---------------------------------------------------------------- ป้าย */

export function ProgressBar({ stats, className }: { stats: Pick<Stats, "done" | "total">; className?: string }) {
  const pct = percent(stats);
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={PLAN.progress(stats.done, stats.total)} className="h-2.5 flex-1 overflow-hidden rounded-full bg-subtle">
        <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-24 shrink-0 text-right text-sm font-semibold text-ink-2">
        {stats.done}/{stats.total} · {pct}%
      </span>
    </div>
  );
}

const HEALTH_TONE: Record<Health, string> = {
  normal: "bg-done-soft text-done",
  risk: "bg-pending-soft text-pending",
  late: "bg-danger-soft text-danger",
};
export function HealthBadge({ health }: { health: Health }) {
  return <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-semibold", HEALTH_TONE[health])}>{PLAN.healths[health]}</span>;
}
export function StatusBadge({ status }: { status: PlanStatus }) {
  return <span className="rounded-full border border-line px-2.5 py-0.5 text-sm font-medium text-ink-2">{PLAN.statuses[status]}</span>;
}

/* ---------------------------------------------------------------- ฟอร์มเป้าหมาย/โปรเจกต์ */

export type PlanFormTarget =
  | { kind: "goal"; item?: Goal; parentId?: string | null }
  | { kind: "project"; item?: Project; goalId?: string | null };

const label = "text-sm font-semibold text-ink-2";

/** สร้าง/แก้เป้าหมายหรือโปรเจกต์ในหน้าต่างเดียว — บันทึกแล้วจอเปลี่ยนทันที */
export function PlanForm({ target, data, onClose }: { target: PlanFormTarget; data: PlanData; onClose: () => void }) {
  const isGoal = target.kind === "goal";
  const item = target.item;
  const [form, setForm] = useState({
    name: item?.name ?? "",
    description: item?.description ?? "",
    ownerId: item?.owner_id ?? data.me,
    targetDate: item?.target_date ?? "",
    status: item?.status ?? "planning",
    health: item?.health_override ?? "",
    parent: (isGoal ? (target.item?.parent_id ?? target.parentId) : (target.item?.goal_id ?? target.goalId)) ?? "",
    every: String(target.kind === "project" ? (target.item?.update_every_days ?? 7) : 7),
  });
  const [missing, setMissing] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const optimistic = (qc: QueryClient, v: Values) => {
    const shared = {
      name: String(v.name),
      description: String(v.description ?? ""),
      owner_id: orNull(v.ownerId),
      target_date: orNull(v.targetDate),
      status: v.status as PlanStatus,
      health_override: (orNull(v.health) as Health | null) ?? null,
    };
    patchPlan(qc, (d) => {
      if (isGoal) {
        const next: Goal = { id: String(v.id), parent_id: orNull(v.parentId), archived: false, ...shared };
        return { ...d, goals: item ? d.goals.map((g) => (g.id === next.id ? { ...g, ...next } : g)) : [...d.goals, next] };
      }
      const next = { id: String(v.id), goal_id: orNull(v.goalId), archived: false, update_every_days: Number(v.every), created_at: new Date().toISOString(), ...shared };
      return { ...d, projects: item ? d.projects.map((p) => (p.id === next.id ? { ...p, ...next, created_at: p.created_at } : p)) : [...d.projects, next] };
    });
  };
  const action = isGoal ? (item ? saveGoal : createGoal) : item ? saveProject : createProject;
  const mutation = useAction(action, { optimistic, onDone: onClose, success: item ? undefined : `${PLAN.create}${isGoal ? PLAN.goal : PLAN.project}แล้ว` });
  const archive = useAction(isGoal ? archiveGoal : archiveProject, {
    optimistic: (qc, v) =>
      patchPlan(qc, (d) =>
        isGoal ? { ...d, goals: d.goals.map((g) => (g.id === v.id ? { ...g, archived: Boolean(v.archived) } : g)) } : { ...d, projects: d.projects.map((p) => (p.id === v.id ? { ...p, archived: Boolean(v.archived) } : p)) },
      ),
  });

  const parentOptions = isGoal ? data.goals.filter((g) => !g.archived && canNest(data.goals, item?.id ?? null, g.id)) : data.goals.filter((g) => !g.archived);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setMissing(true);
    const base = { id: item?.id ?? newId(), name: form.name, description: form.description, ownerId: form.ownerId, targetDate: form.targetDate, status: form.status, health: form.health };
    const where = isGoal ? { parentId: form.parent } : { goalId: form.parent, every: form.every };
    mutation.mutate({ ...base, ...where, ...(item ? {} : { teamId: data.teamId }) });
  };

  const doArchive = () => {
    if (!item) return;
    archive.mutate({ id: item.id, archived: true });
    showToast({ text: PLAN.archived, action: { label: ACTION.undo, run: () => archive.mutate({ id: item.id, archived: false }) } });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto text-ink sm:max-w-xl">
        <DialogHeader className="text-left">
          <DialogTitle>{item ? (isGoal ? PLAN.editGoal : PLAN.editProject) : isGoal ? PLAN.addGoal : PLAN.addProject}</DialogTitle>
          <DialogDescription>{PLAN.subtitle}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <label className="flex flex-col gap-1">
            <span className={label}>{PLAN.name}</span>
            <input autoFocus className={inputClass} value={form.name} maxLength={isGoal ? 120 : 80} aria-invalid={missing && !form.name.trim()} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={label}>{PLAN.description}</span>
            <textarea className={cn(inputClass, "py-2")} rows={3} maxLength={2000} value={form.description} onChange={(e) => set({ description: e.target.value })} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className={label}>{PLAN.owner}</span>
              <select className={inputClass} value={form.ownerId} onChange={(e) => set({ ownerId: e.target.value })}>
                <option value="">{PLAN.noOwner}</option>
                {data.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className={label}>{PLAN.targetDate}</span>
              <input type="date" className={inputClass} value={form.targetDate} onChange={(e) => set({ targetDate: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <span className={label}>{PLAN.status}</span>
              <select className={inputClass} value={form.status} onChange={(e) => set({ status: e.target.value as PlanStatus })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PLAN.statuses[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className={label}>{PLAN.health}</span>
              <select className={inputClass} value={form.health} onChange={(e) => set({ health: e.target.value })}>
                <option value="">{PLAN.healthAuto}</option>
                {HEALTHS.map((h) => (
                  <option key={h} value={h}>
                    {PLAN.healths[h]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className={label}>{isGoal ? PLAN.parent : PLAN.goal}</span>
              <select className={inputClass} value={form.parent} onChange={(e) => set({ parent: e.target.value })}>
                <option value="">{PLAN.noParent}</option>
                {parentOptions.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            {isGoal ? null : (
              <label className="flex flex-col gap-1">
                <span className={label}>{PLAN.every}</span>
                <input type="number" min={1} max={90} className={inputClass} value={form.every} onChange={(e) => set({ every: e.target.value })} />
              </label>
            )}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            {item ? (
              <Button type="button" variant="ghost" className="min-h-11 text-danger" onClick={doArchive}>
                {PLAN.archive}
              </Button>
            ) : null}
            <Button type="button" variant="outline" className="ml-auto min-h-11" onClick={onClose}>
              {PLAN.cancel}
            </Button>
            <Button type="submit" className="min-h-11" disabled={mutation.isPending}>
              {item ? PLAN.save : PLAN.create}
            </Button>
          </div>
        </form>
        {isGoal && item ? <PlanComments entity="goal" id={item.id} data={data} /> : null}
      </DialogContent>
    </Dialog>
  );
}

/* ---------------------------------------------------------------- งาน */

/** แถวงาน: ติ๊กเสร็จ (ความคืบหน้าทุกชั้นขยับทันที) ติดขัด ย้ายโปรเจกต์ (ลากหรือเลือก) งานย่อย */
export function PlanTaskRow({ task, projects }: { task: PlanTask; projects: Project[] }) {
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState("");
  const done = useAction(setTodoDone, { optimistic: (qc, v) => patchTask(qc, v.id, { done_at: v.done ? new Date().toISOString() : null }) });
  const blocked = useAction(setTaskBlocked, { optimistic: (qc, v) => patchTask(qc, v.id, { is_blocked: Boolean(v.blocked) }) });
  const move = useAction(moveTask, { optimistic: (qc, v) => patchTask(qc, v.id, { project_id: orNull(v.projectId) }) });
  const tick = useAction(setItemDone, {
    optimistic: (qc, v) =>
      patchPlan(qc, (d) => ({ ...d, tasks: d.tasks.map((t) => ({ ...t, items: t.items.map((i) => (i.id === v.id ? { ...i, done_at: v.done ? "now" : null } : i)) })) })),
  });
  const add = useAction(addItem, { onDone: () => setItem("") });

  const toggleDone = () => {
    const next = !task.done_at;
    done.mutate({ id: task.id, done: next });
    if (next) showToast({ text: PLAN.taskDone, action: { label: ACTION.undo, run: () => done.mutate({ id: task.id, done: false }) } });
  };
  const moveTo = (projectId: string) => {
    const from = task.project_id ?? "";
    move.mutate({ id: task.id, projectId });
    showToast({ text: PLAN.moved, action: { label: ACTION.undo, run: () => move.mutate({ id: task.id, projectId: from }) } });
  };

  const due = task.deadline ?? task.due_date;
  const late = !task.done_at && due !== null && due < todayKey();
  const itemsDone = task.items.filter((i) => i.done_at).length;

  return (
    <li draggable onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, task.id)} className="border-b border-line last:border-b-0">
      <div className="flex flex-wrap items-center gap-2 py-2">
        <GripVertical aria-hidden="true" className="hidden size-4 shrink-0 cursor-grab text-ink-3 sm:block" />
        <button
          type="button"
          aria-pressed={Boolean(task.done_at)}
          aria-label={`${task.done_at ? PLAN.reopen : PLAN.markDone}: ${task.title}`}
          onClick={toggleDone}
          className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-subtle"
        >
          <span className={cn("flex size-6 items-center justify-center rounded-full border-2 border-ink-3", task.done_at && "border-done bg-done text-surface")}>
            {task.done_at ? <Check aria-hidden="true" className="size-4" /> : null}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className={cn("break-words text-[15px] font-semibold", task.done_at && "text-ink-3 line-through")}>{task.title}</p>
          <p className="flex flex-wrap gap-x-3 text-sm text-ink-2">
            {due ? <span className={cn(late && "font-semibold text-danger")}>{PLAN.due} {formatDay(due)}</span> : null}
            {task.items.length ? (
              <span>
                {PLAN.checklist} {itemsDone}/{task.items.length}
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={task.is_blocked ? "default" : "outline"}
            aria-pressed={task.is_blocked}
            className={cn("min-h-11", task.is_blocked && "bg-pending text-surface")}
            onClick={() => blocked.mutate({ id: task.id, blocked: !task.is_blocked })}
          >
            {PLAN.blocked}
          </Button>
          <select aria-label={`${PLAN.moveTo}: ${task.title}`} className={cn(inputClass, "w-auto max-w-44")} value={task.project_id ?? ""} onChange={(e) => moveTo(e.target.value)}>
            <option value="">{PLAN.noProject}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {PLAN.moveTo} {p.name}
              </option>
            ))}
          </select>
          <Button type="button" variant="outline" className="min-h-11" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <ChevronRight aria-hidden="true" className={cn("size-4 transition-transform", open && "rotate-90")} />
            {PLAN.checklist}
          </Button>
        </div>
      </div>
      {open ? (
        <div className="mb-2 ml-11 rounded-xl bg-subtle px-3 py-1">
          <ul>
            {task.items.map((i) => (
              <li key={i.id} className="flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={Boolean(i.done_at)}
                  aria-label={`${PLAN.markDone}: ${i.title}`}
                  onClick={() => tick.mutate({ id: i.id, done: !i.done_at })}
                  className="flex size-11 shrink-0 cursor-pointer items-center justify-center"
                >
                  <span className={cn("flex size-5 items-center justify-center rounded-full border-2 border-ink-3", i.done_at && "border-done bg-done text-surface")}>
                    {i.done_at ? <Check aria-hidden="true" className="size-3" /> : null}
                  </span>
                </button>
                <span className={cn("min-w-0 flex-1 break-words text-[15px]", i.done_at && "text-ink-3 line-through")}>{i.title}</span>
              </li>
            ))}
          </ul>
          <form
            className="flex items-center gap-2 py-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (item.trim()) add.mutate({ id: task.id, title: item.trim() });
            }}
          >
            <Plus aria-hidden="true" className="size-5 shrink-0 text-ink-3" />
            <input aria-label={PLAN.addItem} placeholder={PLAN.addItem} value={item} maxLength={200} onChange={(e) => setItem(e.target.value)} className="min-h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3" />
            {item.trim() ? (
              <Button type="submit" className="min-h-11" disabled={add.isPending}>
                {PLAN.addItem}
              </Button>
            ) : null}
          </form>
        </div>
      ) : null}
    </li>
  );
}

/** ช่องเพิ่มงานใหม่ใต้โปรเจกต์ */
export function AddTask({ data, projectId }: { data: PlanData; projectId: string }) {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const mutation = useAction(addProjectTask, {
    optimistic: (qc, v) =>
      patchPlan(qc, (d) => ({
        ...d,
        tasks: [...d.tasks, { id: String(v.id), title: String(v.title), project_id: projectId, done_at: null, due_date: orNull(v.due), deadline: null, is_blocked: false, items: [], assignees: [] }],
      })),
  });
  return (
    <form
      className="flex flex-wrap items-center gap-2 pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        mutation.mutate({ id: newId(), teamId: data.teamId, projectId, title: title.trim(), due });
        setTitle("");
        setDue("");
      }}
    >
      <input aria-label={PLAN.taskName} placeholder={PLAN.taskName} className={cn(inputClass, "min-w-48 flex-1")} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
      <input aria-label={PLAN.due} type="date" className={cn(inputClass, "w-auto")} value={due} onChange={(e) => setDue(e.target.value)} />
      <Button type="submit" className="min-h-11" disabled={!title.trim()}>
        <Plus aria-hidden="true" className="size-4" />
        {PLAN.addTask}
      </Button>
    </form>
  );
}

/** ใช้กับกล่องที่รับงานที่ลากมาวาง */
export function useDropTask(projectId: string | null, data: PlanData) {
  const [over, setOver] = useState(false);
  const move = useAction(moveTask, { optimistic: (qc, v) => patchTask(qc, v.id, { project_id: orNull(v.projectId) }) });
  return {
    over,
    props: {
      onDragOver: (e: React.DragEvent) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (e: React.DragEvent) => {
        setOver(false);
        const id = e.dataTransfer.getData(DRAG_TYPE);
        const task = data.tasks.find((t) => t.id === id);
        if (!task || task.project_id === projectId) return;
        const from = task.project_id ?? "";
        move.mutate({ id, projectId: projectId ?? "" });
        showToast({ text: PLAN.moved, action: { label: ACTION.undo, run: () => move.mutate({ id, projectId: from }) } });
      },
    },
  };
}
