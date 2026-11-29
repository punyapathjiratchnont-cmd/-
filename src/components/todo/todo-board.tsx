"use client";

import { CalendarDays, ChevronRight, Flag, FolderKanban, GripVertical, HandHelping, MessageSquare, Plus, User, Users, type LucideIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { addItem, claimTodo, deleteItem, removeAssignee, setItemDone } from "@/app/todo/actions";
import { Avatar } from "@/components/avatar";
import { PlanForm, usePlan, type PlanFormTarget } from "@/components/plan/plan-ui";
import { ProjectView } from "@/components/plan/project-view";
import { SubmitWork } from "@/components/todo/submit-work";
import { TodoCardAttachments } from "@/components/todo/todo-attachments";
import { TodoSheet } from "@/components/todo/todo-sheet";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/zform";
import { useAction, type Values } from "@/hooks/use-action";
import { useTodos } from "@/hooks/use-work";
import { formatDay } from "@/lib/date";
import { qk } from "@/lib/queries";
import { FORMER, TODO } from "@/lib/th";
import { PRIORITY_COLORS, type Todo, type TodoData } from "@/lib/todo";
import { cn } from "@/lib/utils";
import { todayKey } from "@/lib/work";

/** วงกลมติ๊กแบบรายการ to-do */
const tick = (done: boolean) =>
  cn("size-5 min-h-0 shrink-0 rounded-full border-2 border-ink-3 p-0 text-[11px] leading-none shadow-none", done && "border-done bg-done-soft text-done");

/** แถวพิมพ์เพิ่มงานย่อยท้ายรายการ: พิมพ์แล้วกด Enter ได้ต่อเนื่อง */
function AddItem({ todoId }: { todoId: string }) {
  const [title, setTitle] = useState("");
  const mutation = useAction(addItem, { onDone: () => setTitle("") });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim() && !mutation.isPending) mutation.mutate({ id: todoId, title: title.trim() });
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-3 py-1.5">
      <Plus aria-hidden="true" className="size-5 shrink-0 text-ink-3" />
      <input
        aria-label={TODO.itemTitle}
        value={title}
        maxLength={200}
        placeholder={TODO.addItem}
        onChange={(e) => setTitle(e.target.value)}
        className="min-h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-3 focus-visible:border-b focus-visible:border-ring"
      />
      {title.trim() ? (
        <Button type="submit" size="sm" disabled={mutation.isPending}>
          {TODO.addShort}
        </Button>
      ) : null}
    </form>
  );
}

type DragZone = "mine" | "central";

function readTodoOrder(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function TodoBoard() {
  const { ready, me, teamId, members, todos } = useTodos();
  const plan = usePlan();
  const [tag, setTag] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  // null = ปิด, "new" = เพิ่มงาน, อื่น ๆ = id ของงานที่กำลังแก้
  const [dialog, setDialog] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState<PlanFormTarget | null>(null);
  const [dragTodo, setDragTodo] = useState<{ id: string; zone: DragZone } | null>(null);
  const [dropZone, setDropZone] = useState<DragZone | null>(null);
  const [overTodoId, setOverTodoId] = useState<string | null>(null);
  const orderKey = `todo-board-order:${teamId ?? "default"}`;
  const [todoOrder, setTodoOrder] = useState<string[]>(() => readTodoOrder(orderKey));

  const claimMut = useAction(claimTodo, {
    success: TODO.claimed,
    optimistic: (qc, v: Values) =>
      qc.setQueryData<TodoData>(qk.todos, (d) =>
        d
          ? {
              ...d,
              todos: d.todos.map((t) =>
                t.id === v.id && !t.assignees.includes(me)
                  ? { ...t, assignees: [...t.assignees, me], givenBy: { ...t.givenBy, [me]: me } }
                  : t,
              ),
            }
          : d,
      ),
  });

  const releaseMut = useAction(removeAssignee, {
    success: "ย้ายกลับไปงานกลางแล้ว",
    optimistic: (qc, v: Values) =>
      qc.setQueryData<TodoData>(qk.todos, (d) =>
        d
          ? {
              ...d,
              todos: d.todos.map((t) =>
                t.id === v.id ? { ...t, assignees: t.assignees.filter((u) => u !== me) } : t,
              ),
            }
          : d,
      ),
  });

  if (!ready || !teamId) {
    return (
      <p role="alert" className="rounded-2xl bg-pending-soft p-4 text-sm font-semibold text-pending">
        {ready ? TODO.noTeam : TODO.notReady}
      </p>
    );
  }

  const sortByOrder = (list: Todo[]) =>
    [...list].sort((a, b) => {
      const ia = todoOrder.indexOf(a.id);
      const ib = todoOrder.indexOf(b.id);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });

  const reorderInList = (list: Todo[], fromId: string, toId: string) => {
    if (fromId === toId) return;
    const ids = list.map((t) => t.id);
    const fromIdx = ids.indexOf(fromId);
    const toIdx = ids.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const nextGroup = [...ids];
    const [moved] = nextGroup.splice(fromIdx, 1);
    nextGroup.splice(toIdx, 0, moved);
    const rest = todoOrder.filter((id) => !nextGroup.includes(id));
    const merged = [...nextGroup, ...rest];
    setTodoOrder(merged);
    try {
      window.localStorage.setItem(orderKey, JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
  };

  const nameOf = new Map(members.map((m) => [m.id, m.name]));
  const liveProjects = plan.ready ? plan.projects.filter((p) => !p.archived) : [];
  const tags = [
    ...new Set([
      ...todos.flatMap((t) => (t.tag ? [t.tag] : [])),
      ...liveProjects.map((p) => p.name),
    ]),
  ].sort((a, b) => a.localeCompare(b, "th"));
  const activeTag = tag && tags.includes(tag) ? tag : null;
  const shown = activeTag ? todos.filter((t) => t.tag === activeTag) : todos;

  // หาโปรเจกต์ที่ตรงกับแท็กที่กดเลือก
  const activeProject = activeTag
    ? liveProjects.find((p) => p.name.trim().toLowerCase() === activeTag.trim().toLowerCase())
    : undefined;
  const memberOf = new Map(members.map((m) => [m.id, m]));
  const unfinished = shown.filter((t) => !t.done_at);
  const mine = sortByOrder(unfinished.filter((t) => t.assignees.includes(me)));
  // งานกลางที่เรารับแล้วย้ายไปฝั่ง "งานของเรา" ฝั่งนี้เหลือที่ยังว่างและที่เพื่อนรับไป
  const central = sortByOrder(unfinished.filter((t) => !t.assignees.includes(me) && (t.central || t.assignees.length === 0)));
  const others = unfinished.filter((t) => !t.assignees.includes(me) && !t.central && t.assignees.length > 0);
  const done = shown.filter((t) => t.done_at);

  const moveBetweenZones = (todoId: string, from: DragZone, to: DragZone) => {
    if (from === to) return;
    if (to === "mine") claimMut.mutate({ id: todoId });
    else releaseMut.mutate({ id: todoId, userId: me });
  };

  const toggle = (id: string) => setExpandedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const row = (t: Todo, zone?: DragZone, zoneList?: Todo[]) => {
    const expanded = expandedIds.includes(t.id);
    const doneItems = t.items.filter((i) => i.done_at).length;
    const names = t.assignees.map((id) => nameOf.get(id) ?? FORMER).join(", ");
    const giver = t.givenBy[me];
    const mineHow = !t.assignees.includes(me) || !giver ? null : giver === me ? (t.central ? TODO.selfClaimed : TODO.helping) : TODO.givenToYou(nameOf.get(giver) ?? FORMER);
    const late = (date: string) => !t.done_at && date < todayKey();
    const pill = "flex items-center gap-1 rounded-full px-2.5 py-0.5";
    const dates = [
      { label: TODO.due, value: t.due_date },
      { label: TODO.deadline, value: t.deadline },
    ];
    const canDrag = Boolean(zone) && !t.done_at;
    const isDragging = dragTodo?.id === t.id;
    const isOver = overTodoId === t.id && dragTodo !== null && dragTodo.id !== t.id && dragTodo.zone === zone;

    return (
      <li
        key={t.id}
        draggable={canDrag}
        onDragStart={(e) => {
          if (!zone) return;
          setDragTodo({ id: t.id, zone });
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/x-todo-id", t.id);
          e.dataTransfer.setData("text/x-todo-zone", zone);
        }}
        onDragOver={(e) => {
          if (!dragTodo || !zone) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (dragTodo.zone === zone && dragTodo.id !== t.id && overTodoId !== t.id) {
            setOverTodoId(t.id);
          }
        }}
        onDragLeave={() => {
          if (overTodoId === t.id) setOverTodoId(null);
        }}
        onDrop={(e) => {
          if (!dragTodo || !zone) return;
          e.preventDefault();
          e.stopPropagation();
          if (dragTodo.zone === zone && zoneList) {
            reorderInList(zoneList, dragTodo.id, t.id);
          } else {
            moveBetweenZones(dragTodo.id, dragTodo.zone, zone);
          }
          setDragTodo(null);
          setDropZone(null);
          setOverTodoId(null);
        }}
        onDragEnd={() => {
          setDragTodo(null);
          setDropZone(null);
          setOverTodoId(null);
        }}
        className={cn(
          "border-b border-line transition-all duration-150 last:border-b-0",
          canDrag && "cursor-grab active:cursor-grabbing",
          isDragging && "scale-[0.99] opacity-40",
          isOver && "border-t-2 border-t-brand bg-brand/[0.04]",
        )}
      >
        <div className="flex flex-col gap-2.5 py-3.5">
          <div className="flex items-start gap-1.5">
            {canDrag ? (
              <span
                aria-hidden="true"
                title="คลิกค้างเพื่อลากย้ายหรือสลับลำดับ"
                className="mt-0.5 -ml-1 inline-flex shrink-0 items-center text-ink-3/70 hover:text-ink-2"
              >
                <GripVertical className="size-4" />
              </span>
            ) : null}
            <button type="button" onClick={() => setDialog(t.id)} className="min-w-0 flex-1 cursor-pointer text-left">
              <span className={cn("block break-words text-base font-bold hover:text-brand", t.done_at && "text-ink-3 line-through")}>{t.title}</span>
            </button>
          </div>

          {t.priority < 4 || t.due_date || t.deadline || t.tag || t.labels.length ? (
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-2">
              {t.tag ? <span className={cn(pill, "bg-brand-soft font-semibold text-brand")}>{t.tag}</span> : null}
              {t.priority < 4 ? (
                <span className={cn(pill, "bg-subtle")}>
                  <Flag aria-hidden="true" className="size-3.5" style={{ color: PRIORITY_COLORS[t.priority] }} />
                  {TODO.priority} {TODO.priorities[t.priority as 1 | 2 | 3]}
                </span>
              ) : null}
              {dates.map(({ label, value }) =>
                value ? (
                  <span key={label} className={cn(pill, late(value) ? "bg-danger-soft font-semibold text-danger" : "bg-subtle")}>
                    <CalendarDays aria-hidden="true" className="size-3.5" />
                    {label} {formatDay(value)}
                  </span>
                ) : null,
              )}
              {t.labels.map((l) => (
                <span key={l} className={cn(pill, "border border-line")}>
                  {l}
                </span>
              ))}
            </div>
          ) : null}

          <div className="flex items-center gap-2.5">
            <span className="flex shrink-0 -space-x-2">
              {t.assignees.map((id) => (
                <Avatar key={id} member={memberOf.get(id)} className="size-8" />
              ))}
            </span>
            <div className="min-w-0 text-xs text-ink-2">
              <p className="break-words text-sm font-semibold text-ink">
                {t.assignees.length ? (t.central ? TODO.takenBy(names) : TODO.assignedTo(names)) : TODO.notTaken}
              </p>
              <p className="break-words">
                {t.created_by ? TODO.createdBy(nameOf.get(t.created_by) ?? FORMER) : null}
                {mineHow ? <span className="font-semibold text-brand"> · {mineHow}</span> : null}
              </p>
            </div>
          </div>

          <TodoCardAttachments todoId={t.id} />

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" aria-expanded={expanded} onClick={() => toggle(t.id)}>
              <ChevronRight aria-hidden="true" className={cn("size-4 transition-transform", expanded && "rotate-90")} />
              {TODO.items} {t.items.length ? `${doneItems}/${t.items.length}` : ""}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setDialog(t.id)}>
              <MessageSquare aria-hidden="true" className="size-3.5" />
              {TODO.open} {t.commentCount ? t.commentCount : ""}
            </Button>
            <span className="ml-auto flex flex-wrap items-center gap-2">
              {zone === "mine" && !t.done_at ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={releaseMut.isPending}
                  onClick={() => releaseMut.mutate({ id: t.id, userId: me })}
                  title="ย้ายงานกลับไปงานกลาง"
                  className="text-xs text-ink-2 hover:text-brand"
                >
                  คืนกองกลาง
                </Button>
              ) : null}
              <SubmitWork todo={t} me={me} />
              {/* งานของเพื่อน: กดช่วยแล้วเราเป็นคนทำร่วม งานย้ายไป "งานของเรา" */}
              {!t.done_at && !t.central && t.assignees.length > 0 && !t.assignees.includes(me) ? (
                <ActionButton action={claimTodo} values={{ id: t.id }} size="sm" success={TODO.helpStarted} label={`${TODO.help}: ${t.title}`}>
                  <HandHelping aria-hidden="true" className="size-4" />
                  {TODO.help}
                </ActionButton>
              ) : null}
              {!t.done_at && (t.central || t.assignees.length === 0) && !t.assignees.includes(me) ? (
                <ActionButton action={claimTodo} values={{ id: t.id }} size="sm" variant={t.assignees.length ? "outline" : "default"} success={TODO.claimed}>
                  {t.assignees.length ? TODO.join : TODO.claim}
                </ActionButton>
              ) : null}
            </span>
          </div>
        </div>

        {expanded ? (
          <div className="mb-3 rounded-xl bg-subtle px-3">
            <ul>
              {t.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 border-b border-line py-1.5">
                  <ActionButton action={setItemDone} values={{ id: i.id, done: !i.done_at }} variant="outline" size="sm" pressed={Boolean(i.done_at)} label={`${TODO.markDone}: ${i.title}`} className={tick(Boolean(i.done_at))}>
                    {i.done_at ? "✓" : ""}
                  </ActionButton>
                  <span className={cn("min-w-0 flex-1 break-words text-sm", i.done_at && "text-ink-3 line-through")}>{i.title}</span>
                  <ActionButton action={deleteItem} values={{ id: i.id }} variant="ghost" size="sm" className="text-ink-3" label={`${TODO.removeItem}: ${i.title}`} confirm={TODO.confirmItem(i.title)}>
                    ✕
                  </ActionButton>
                </li>
              ))}
            </ul>
            <AddItem todoId={t.id} />
          </div>
        ) : null}
      </li>
    );
  };

  /** กล่องของแต่ละกลุ่มงาน มีแถบหัวสีต่างกันและรองรับลากวางข้ามกลุ่มระหว่าง งานของเรา ↔ งานกลาง */
  const group = (zone: DragZone, title: string, list: Todo[], empty: string, Icon: LucideIcon, head: string, delay = 0) => {
    const canDropHere = dragTodo !== null && dragTodo.zone !== zone;
    const isDropActive = canDropHere && dropZone === zone;
    return (
      <section
        aria-label={title}
        style={{ animationDelay: `${delay}ms` }}
        onDragOver={(e) => {
          if (!dragTodo) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (dropZone !== zone) setDropZone(zone);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dropZone === zone) {
            setDropZone(null);
          }
        }}
        onDrop={(e) => {
          if (!dragTodo) return;
          e.preventDefault();
          moveBetweenZones(dragTodo.id, dragTodo.zone, zone);
          setDragTodo(null);
          setDropZone(null);
          setOverTodoId(null);
        }}
        className={cn(
          "ui-fade-up overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition-all duration-200 hover:shadow-md",
          canDropHere && "border-dashed border-brand/60",
          isDropActive && "scale-[1.01] border-solid border-brand bg-brand/[0.03] ring-2 ring-brand/40 shadow-md",
        )}
      >
        <h2 className={cn("flex items-center gap-2 px-4 py-3 text-lg font-bold", head)}>
          <Icon aria-hidden="true" className="size-5" />
          {title}
          <span className="ml-auto min-w-7 rounded-full bg-surface px-2 text-center text-sm">{list.length}</span>
        </h2>
        {canDropHere ? (
          <div
            className={cn(
              "mx-4 mt-3 rounded-xl border border-dashed px-3 py-2 text-center text-xs font-semibold transition-colors",
              isDropActive ? "border-brand bg-brand-soft text-brand" : "border-line bg-subtle/60 text-ink-2",
            )}
          >
            {zone === "central" ? "วางที่นี่เพื่อย้ายงานกลับไปงานกลาง" : "วางที่นี่เพื่อรับงานเข้างานของเรา"}
          </div>
        ) : null}
        {list.length ? <ul className="px-4">{list.map((t) => row(t, zone, list))}</ul> : <p className="px-4 py-4 text-sm text-ink-2">{empty}</p>}
      </section>
    );
  };

  /** กลุ่มที่พับเก็บได้ */
  const folded = (title: string, list: Todo[]) =>
    list.length ? (
      <details className="ui-fade-up overflow-hidden rounded-2xl border border-line bg-surface transition-shadow duration-200 hover:shadow-xs">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink-2 outline-none transition-colors hover:bg-subtle focus-visible:bg-subtle">
          {title} {list.length}
        </summary>
        <ul className="border-t border-line px-4">{list.map((t) => row(t))}</ul>
      </details>
    ) : null;

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="ui-fade-up flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={TODO.filter} className="flex flex-wrap items-center gap-2">
          {[null, ...tags].map((value) => (
            <Button
              key={value ?? ""}
              type="button"
              size="sm"
              variant={activeTag === value ? "default" : "outline"}
              aria-pressed={activeTag === value}
              onClick={() => setTag(value)}
              className="transition-transform active:scale-95"
            >
              {value ?? TODO.all}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {plan.ready && plan.teamId ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPlanForm({ kind: "project" })}
              className="transition-transform active:scale-95"
            >
              <Plus aria-hidden="true" className="size-3.5" />
              สร้างแท็กโปรเจกต์
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            onClick={() => setDialog("new")}
            className="transition-transform active:scale-95"
          >
            <Plus aria-hidden="true" className="size-3.5" />
            {TODO.create}
          </Button>
        </div>
      </div>

      {/* เมื่อกดแท็กชื่อโปรเจกต์ → แสดงหน้าโปรเจกต์ (เป้าหมาย/หลักไมล์/อัปเดต/ประวัติ) รวมกับงานเฉพาะแท็กนี้เท่านั้น */}
      {activeTag ? (
        (() => {
          const hasMine = mine.length > 0 || dragTodo?.zone === "central";
          const hasCentral = central.length > 0 || dragTodo?.zone === "mine";
          const taggedTasksSlot = (
            <div className="flex flex-col gap-4">
              {hasMine || hasCentral ? (
                <div className={cn("grid items-start gap-6", hasMine && hasCentral && "lg:grid-cols-2")}>
                  {hasMine ? group("mine", TODO.mine, mine, TODO.noMine, User, "bg-brand text-on-brand [&>span]:text-brand", 0) : null}
                  {hasCentral ? group("central", TODO.central, central, TODO.noCentral, Users, "border-b-2 border-brand bg-brand-soft text-brand", 70) : null}
                </div>
              ) : shown.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line bg-surface p-6 text-center text-sm text-ink-2">
                  ยังไม่มีงานที่มีแท็ก <span className="font-bold text-ink">{activeTag}</span>
                </div>
              ) : null}

              <div className="flex">
                <button
                  type="button"
                  onClick={() => setDialog("new")}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand shadow-sm transition hover:-translate-y-0.5 hover:opacity-90 active:scale-[0.98]"
                >
                  <Plus aria-hidden="true" className="size-4 stroke-[2.5]" />
                  {TODO.create}
                </button>
              </div>

              {folded(TODO.others, others)}
              {folded(TODO.done, done)}
            </div>
          );

          if (activeProject && plan.ready) {
            return (
              <ProjectView
                key={`project-view-${activeProject.id}`}
                id={activeProject.id}
                embedded={{
                  tasksSlot: taggedTasksSlot,
                  todoStats: { done: done.length, total: shown.length },
                }}
              />
            );
          }

          return (
            <div className="ui-fade-up flex flex-col gap-5">
              <section
                aria-label={`โปรเจกต์ ${activeTag}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5"
              >
                <div className="flex items-center gap-2.5">
                  <FolderKanban aria-hidden="true" className="size-5 shrink-0 text-brand" />
                  <div>
                    <h2 className="text-lg font-bold text-ink">{activeTag}</h2>
                    <p className="text-xs text-ink-2">แสดงเฉพาะงานที่มีแท็ก {activeTag} ({done.length}/{shown.length})</p>
                  </div>
                </div>
              </section>
              {taggedTasksSlot}
            </div>
          );
        })()
      ) : (
        <>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {group("mine", TODO.mine, mine, TODO.noMine, User, "bg-brand text-on-brand [&>span]:text-brand", 0)}
            {group("central", TODO.central, central, TODO.noCentral, Users, "border-b-2 border-brand bg-brand-soft text-brand", 70)}
          </div>

          <div className="flex">
            <button
              type="button"
              onClick={() => setDialog("new")}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand shadow-sm transition hover:-translate-y-0.5 hover:opacity-90 active:scale-[0.98]"
            >
              <Plus aria-hidden="true" className="size-4 stroke-[2.5]" />
              {TODO.create}
            </button>
          </div>

          {folded(TODO.others, others)}
          {folded(TODO.done, done)}
        </>
      )}

      {dialog ? (
        <TodoSheet
          key={dialog}
          teamId={teamId}
          me={me}
          todo={todos.find((t) => t.id === dialog)}
          tags={tags}
          members={members}
          defaultTag={activeTag ?? ""}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {planForm && plan.ready && plan.teamId ? (
        <PlanForm target={planForm} data={plan} onClose={() => setPlanForm(null)} />
      ) : null}
    </div>
  );
}
