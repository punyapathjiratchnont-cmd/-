"use client";

import { FolderKanban, GripVertical, Plus, User, Users, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { assignTask, claimTask } from "@/app/work/actions";
import { PlanForm, usePlan, type PlanFormTarget } from "@/components/plan/plan-ui";
import { ProjectView } from "@/components/plan/project-view";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui-classes";
import { AttentionCards } from "@/components/work/attention";
import { NewTaskForm } from "@/components/work/new-task-form";
import { AssignSelect, poolDays } from "@/components/work/pool-view";
import { ClaimButton } from "@/components/work/respond-actions";
import { TaskRow } from "@/components/work/task-row";
import { patchTask, useAction } from "@/hooks/use-action";
import { useWork } from "@/hooks/use-work";
import { ACTION, POOL, PRIORITY, TODO } from "@/lib/th";
import { showToast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { compareWork, todayKey, type TeamTask } from "@/lib/work";

type Zone = "mine" | "pool";

function readOrder(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * หน้า To-do (M1 งานของฉัน + M5 กองกลาง ในหน้าเดียว) ใช้ระบบงานเต็มรูปแบบ:
 * สถานะเดินทางเดียว, การ์ดเหลืองรับงาน/ขอเลื่อน/ปฏิเสธ, ส่งตรวจ, งานร่วม, หยิบงานจากกองกลาง
 * แตะชื่องานเพื่อเปิดรายละเอียด (คอมเมนต์ ประวัติ งานย่อย ไฟล์แนบ) เป็นแผงขวา
 */
export function TodoBoard() {
  const work = useWork();
  const plan = usePlan();
  const { me, projects, members, tasks, names, colors, progress, participants } = work;
  const teamId = plan.teamId ?? work.teams[0]?.id ?? null;
  const orderKey = `todo-board-order:${teamId ?? "default"}`;
  const [projectId, setProjectId] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [priority, setPriority] = useState("");
  const [planForm, setPlanForm] = useState<PlanFormTarget | null>(null);
  const [drag, setDrag] = useState<{ id: string; zone: Zone } | null>(null);
  const [dropZone, setDropZone] = useState<Zone | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [order, setOrder] = useState<string[]>(() => readOrder(orderKey));

  const claim = useAction(claimTask, { optimistic: (qc, v) => patchTask(qc, String(v.id), { status: "todo", owner_id: me }) });
  const release = useAction(assignTask, { optimistic: (qc, v) => patchTask(qc, String(v.id), { status: "pool", owner_id: null }) });

  const teamProjects = projects.filter((p) => p.team_id === teamId);
  const inbox = teamProjects.find((p) => p.is_inbox);
  if (!teamId || !inbox) {
    return (
      <p role="alert" className="rounded-2xl bg-pending-soft p-4 text-sm font-semibold text-pending">
        {teamId ? TODO.notReady : TODO.noTeam}
      </p>
    );
  }

  const today = todayKey();
  const real = teamProjects.filter((p) => !p.is_inbox);
  const active = real.find((p) => p.id === projectId) ?? null;
  const inTeam = new Set(teamProjects.map((p) => p.id));
  const teamTasks = tasks.filter((t) => inTeam.has(t.project_id));
  const shown = active ? teamTasks.filter((t) => t.project_id === active.id) : teamTasks;
  const joined = new Set(participants.filter((p) => p.user_id === me).map((p) => p.task_id));
  const projectName = (id: string) => (active ? undefined : real.find((p) => p.id === id)?.name);

  const sortByOrder = (list: TeamTask[]) =>
    [...list].sort(compareWork).sort((a, b) => {
      const ia = order.indexOf(a.id);
      const ib = order.indexOf(b.id);
      return ia === -1 && ib === -1 ? 0 : ia === -1 ? 1 : ib === -1 ? -1 : ia - ib;
    });
  const mine = sortByOrder(shown.filter((t) => t.status !== "done" && t.status !== "pending" && t.status !== "pool" && (t.owner_id === me || joined.has(t.id))));
  const poolAll = shown.filter((t) => t.status === "pool");
  const labels = [...new Set(poolAll.flatMap((t) => t.labels))].sort((a, b) => a.localeCompare(b, "th"));
  const pool = sortByOrder(poolAll.filter((t) => (!label || t.labels.includes(label)) && (!priority || String(t.priority) === priority)));
  const others = shown.filter((t) => t.status !== "done" && t.status !== "pool" && t.owner_id !== me && !joined.has(t.id)).sort(compareWork);
  const done = shown.filter((t) => t.status === "done").sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  const team = members.filter((m) => m.team_id === teamId);
  // ฟอร์มสร้างงาน: โปรเจกต์ที่เลือกอยู่ (หรือ "ไม่มีโปรเจกต์") เป็นค่าเริ่มต้น
  const formProjects = [active ?? inbox, ...teamProjects.filter((p) => p.id !== (active ?? inbox).id)];

  const reorder = (list: TeamTask[], from: string, to: string) => {
    const ids = list.map((t) => t.id);
    const a = ids.indexOf(from);
    const b = ids.indexOf(to);
    if (a === -1 || b === -1 || a === b) return;
    const [moved] = ids.splice(a, 1);
    ids.splice(b, 0, moved);
    const merged = [...ids, ...order.filter((id) => !ids.includes(id))];
    setOrder(merged);
    try {
      window.localStorage.setItem(orderKey, JSON.stringify(merged));
    } catch {
      // จำลำดับไม่ได้ก็ไม่เป็นไร
    }
  };
  const releaseTask = (t: TeamTask) => {
    release.mutate({ id: t.id, ownerId: "" });
    showToast({ text: TODO.released(t.title), action: { label: ACTION.undo, run: () => claim.mutate({ id: t.id }) } });
  };
  const moveZone = (id: string, from: Zone, to: Zone) => {
    if (from === to) return;
    const t = shown.find((x) => x.id === id);
    if (!t) return;
    if (to === "mine" && t.status === "pool") claim.mutate({ id });
    if (to === "pool" && t.owner_id === me && t.task_type === "single") releaseTask(t);
  };
  const endDrag = () => {
    setDrag(null);
    setDropZone(null);
    setOverId(null);
  };

  /** แถวงานลากได้: ลากข้ามกล่อง = หยิบ/คืนกองกลาง, ลากในกล่อง = สลับลำดับ */
  const row = (t: TeamTask, zone: Zone, list: TeamTask[], action?: ReactNode) => {
    const canDrag = zone === "pool" || (t.owner_id === me && t.task_type === "single");
    return (
      <li
        key={t.id}
        draggable={canDrag}
        onDragStart={(e) => {
          setDrag({ id: t.id, zone });
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/x-task-id", t.id);
        }}
        onDragOver={(e) => {
          if (!drag) return;
          e.preventDefault();
          if (drag.zone === zone && drag.id !== t.id && overId !== t.id) setOverId(t.id);
        }}
        onDrop={(e) => {
          if (!drag) return;
          e.preventDefault();
          e.stopPropagation();
          if (drag.zone === zone) reorder(list, drag.id, t.id);
          else moveZone(drag.id, drag.zone, zone);
          endDrag();
        }}
        onDragEnd={endDrag}
        className={cn(
          "group/row relative border-b border-line transition-all duration-150 last:border-b-0",
          drag?.id === t.id && "opacity-40",
          overId === t.id && drag?.zone === zone && drag.id !== t.id && "border-t-2 border-t-brand",
        )}
      >
        {canDrag ? (
          <span aria-hidden="true" title={TODO.dragHint} className="absolute top-1/2 left-1 z-10 hidden -translate-y-1/2 cursor-grab text-ink-3 group-hover/row:block">
            <GripVertical className="size-4" />
          </span>
        ) : null}
        <TaskRow task={t} today={today} names={names} colors={colors} progress={progress[t.id]} project={projectName(t.project_id)} me={me} action={action} />
        {zone === "pool" && poolDays(t) >= 7 ? <p className="bg-pending-soft px-4 py-1 text-[13px] font-semibold text-pending">{POOL.stale(poolDays(t))}</p> : null}
      </li>
    );
  };

  const box = (zone: Zone, title: string, Icon: LucideIcon, head: string, list: TeamTask[], empty: string, extra?: ReactNode, action?: (t: TeamTask) => ReactNode) => {
    const canDrop = drag !== null && drag.zone !== zone;
    return (
      <section
        aria-label={title}
        onDragOver={(e) => {
          if (!drag) return;
          e.preventDefault();
          if (dropZone !== zone) setDropZone(zone);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dropZone === zone) setDropZone(null);
        }}
        onDrop={(e) => {
          if (!drag) return;
          e.preventDefault();
          moveZone(drag.id, drag.zone, zone);
          endDrag();
        }}
        className={cn(
          "ui-fade-up overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition-all duration-200",
          canDrop && "border-dashed border-brand/60",
          canDrop && dropZone === zone && "border-solid border-brand ring-2 ring-brand/40",
        )}
      >
        <h2 className={cn("flex items-center gap-2 px-4 py-3 text-lg font-bold", head)}>
          <Icon aria-hidden="true" className="size-5" />
          {title}
          <span className="ml-auto min-w-7 rounded-full bg-surface px-2 text-center text-sm text-brand">{list.length}</span>
        </h2>
        {canDrop ? (
          <p className={cn("mx-4 mt-3 rounded-xl border border-dashed px-3 py-2 text-center text-xs font-semibold", dropZone === zone ? "border-brand bg-brand-soft text-brand" : "border-line text-ink-2")}>
            {zone === "pool" ? TODO.dropToPool : TODO.dropToMine}
          </p>
        ) : null}
        {extra}
        {list.length ? <ul>{list.map((t) => row(t, zone, list, action?.(t)))}</ul> : <p className="px-4 py-4 text-sm text-ink-2">{empty}</p>}
      </section>
    );
  };

  const folded = (title: string, list: TeamTask[]) =>
    list.length ? (
      <details className="ui-fade-up overflow-hidden rounded-2xl border border-line bg-surface">
        <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-semibold text-ink-2 hover:bg-subtle">
          {title} {list.length}
        </summary>
        <ul className="border-t border-line">
          {list.map((t) => (
            <li key={t.id} className="border-b border-line last:border-b-0">
              <TaskRow task={t} today={today} names={names} colors={colors} progress={progress[t.id]} project={projectName(t.project_id)} />
            </li>
          ))}
        </ul>
      </details>
    ) : null;

  const poolFilters = (
    <div role="group" aria-label={POOL.filter} className="grid grid-cols-2 gap-2 border-b border-line px-4 py-2.5">
      <select aria-label={POOL.label} className={cn(inputClass, "text-sm")} value={label} onChange={(e) => setLabel(e.target.value)}>
        <option value="">{POOL.allLabels}</option>
        {labels.map((l) => (
          <option key={l} value={l}>
            @{l}
          </option>
        ))}
      </select>
      <select aria-label={POOL.priority} className={cn(inputClass, "text-sm")} value={priority} onChange={(e) => setPriority(e.target.value)}>
        <option value="">{POOL.allPriorities}</option>
        <option value="1">{PRIORITY[1]}</option>
        <option value="4">{PRIORITY[4]}</option>
      </select>
    </div>
  );

  const tasksSlot = (
    <div className="flex flex-col gap-5">
      <AttentionCards tasks={teamTasks} me={me} today={today} names={names} colors={colors} progress={progress} projects={teamProjects} />
      <div className="ui-fade-up rounded-2xl border border-line bg-surface p-3 shadow-xs">
        <NewTaskForm key={active?.id ?? "inbox"} projects={formProjects} members={team} me={me} defaultOwner="me" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {box("mine", TODO.mine, User, "bg-brand text-on-brand", mine, TODO.noMine, undefined, (t) =>
          t.owner_id === me && t.task_type === "single" ? (
            <Button type="button" variant="ghost" size="sm" className="text-xs text-ink-2" onClick={() => releaseTask(t)}>
              {TODO.release}
            </Button>
          ) : undefined,
        )}
        {box("pool", TODO.central, Users, "border-b-2 border-brand bg-brand-soft text-brand", pool, poolAll.length ? POOL.noMatch : TODO.noCentral, poolAll.length ? poolFilters : null, (t) => (
          <span className="flex items-center gap-2">
            <AssignSelect task={t} team={team} me={me} />
            <ClaimButton id={t.id} me={me} />
          </span>
        ))}
      </div>
      {folded(TODO.others, others)}
      {folded(TODO.done, done)}
    </div>
  );

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="ui-fade-up flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={TODO.filter} className="flex flex-wrap items-center gap-2">
          {[null, ...real].map((p) => (
            <Button
              key={p?.id ?? "all"}
              type="button"
              size="sm"
              variant={(active?.id ?? null) === (p?.id ?? null) ? "default" : "outline"}
              aria-pressed={(active?.id ?? null) === (p?.id ?? null)}
              onClick={() => setProjectId(p?.id ?? null)}
              className="transition-transform active:scale-95"
            >
              {p?.name ?? TODO.all}
            </Button>
          ))}
        </div>
        {plan.ready && plan.teamId ? (
          <Button type="button" size="sm" variant="outline" onClick={() => setPlanForm({ kind: "project" })}>
            <Plus aria-hidden="true" className="size-3.5" />
            {TODO.newProject}
          </Button>
        ) : null}
      </div>

      {active && plan.ready && plan.projects.some((p) => p.id === active.id) ? (
        <ProjectView key={active.id} id={active.id} embedded={{ tasksSlot, todoStats: { done: done.length, total: shown.length } }} />
      ) : active ? (
        <div className="ui-fade-up flex flex-col gap-5">
          <section className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface p-4 shadow-xs">
            <FolderKanban aria-hidden="true" className="size-5 shrink-0 text-brand" />
            <div>
              <h2 className="text-lg font-bold">{active.name}</h2>
              <p className="text-xs text-ink-2">{shown.length ? TODO.projectTasks(active.name, done.length, shown.length) : TODO.noProjectTasks(active.name)}</p>
            </div>
          </section>
          {tasksSlot}
        </div>
      ) : (
        tasksSlot
      )}

      {planForm && plan.ready && plan.teamId ? <PlanForm target={planForm} data={plan} onClose={() => setPlanForm(null)} /> : null}
    </div>
  );
}
