"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { QuickAdd } from "@/components/quick-add";
import { TaskDetail } from "@/components/task-detail";
import { TaskRow } from "@/components/task-item";
import { useT } from "@/hooks/use-settings";
import { useTasks } from "@/hooks/use-tasks";
import { useToday } from "@/hooks/use-today";
import { addDays, formatDayFull } from "@/lib/date";
import { compareTasks, INBOX, type Task } from "@/lib/tasks";

const PROJECT_PREFIX = "p:";
const LABEL_PREFIX = "l:";
const DEFAULT_VIEW = "today";
const UNDO_MS = 6000;

// มุมมองที่เปิดอยู่เก็บใน URL hash (#inbox, #upcoming, #p:xxxx) → รีเฟรช/กด back/แชร์ลิงก์แล้วยังอยู่หน้าเดิม
const subscribeHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const readHash = () => {
  try {
    return decodeURIComponent(window.location.hash.slice(1)) || DEFAULT_VIEW;
  } catch {
    return DEFAULT_VIEW;
  }
};
const setView = (v: string) => {
  window.location.hash = encodeURIComponent(v);
};

export function TasksApp({ userKey }: { userKey: string }) {
  const tr = useT();
  const today = useToday();
  const { tasks, projects, addTask, toggleTask, completeTask: completeTaskInStore, addProject, deleteProject } =
    useTasks(userKey);

  const view = useSyncExternalStore(subscribeHash, readHash, () => DEFAULT_VIEW);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingProject, setAddingProject] = useState(false);
  const [projectDraft, setProjectDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  // แถบ "ทำเสร็จแล้ว — เลิกทำ" กันกดติ๊กพลาด (เหมือน Todoist)
  const [justDone, setJustDone] = useState<{ title: string; undo: () => void } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(undoTimer.current), []);
  const completeTask = (t: Task) => {
    clearTimeout(undoTimer.current);
    if (t.done) {
      toggleTask(t.id); // คืนงานที่เสร็จแล้วกลับมาทำต่อ
      setJustDone(null);
      return;
    }
    // งานทำซ้ำจะเลื่อนไปรอบถัดไป — undo ย้อนกลับได้ทั้งสองกรณี
    setJustDone({ title: t.title, undo: completeTaskInStore(t, today ?? "") });
    undoTimer.current = setTimeout(() => setJustDone(null), UNDO_MS);
  };

  const sorted = useMemo(() => [...tasks].sort(compareTasks), [tasks]);

  if (!today) return <TasksSkeleton />;
  const tomorrow = addDays(today, 1);

  // โปรเจกต์ที่เลือกอยู่ถูกลบ → กลับไป Inbox
  const projectId = view.startsWith(PROJECT_PREFIX) ? view.slice(PROJECT_PREFIX.length) : null;
  const project = projectId ? projects.find((p) => p.id === projectId) : undefined;
  const activeView = projectId && !project ? "inbox" : view;

  const open = sorted.filter((t) => !t.done);
  const overdue = open.filter((t) => t.due && t.due < today);
  const dueToday = open.filter((t) => t.due === today);
  const upcoming = open.filter((t) => t.due && t.due > today);
  const inbox = open.filter((t) => t.project === INBOX);
  const done = sorted
    .filter((t) => t.done)
    .sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));

  const projectName = (id: string) => projects.find((p) => p.id === id)?.name;
  const editing = editingId ? tasks.find((t) => t.id === editingId) : undefined;

  // ป้ายกำกับที่ใช้อยู่ (นับเฉพาะงานที่ยังไม่เสร็จ) — กดที่แถบข้างเพื่อกรอง
  const labelName = view.startsWith(LABEL_PREFIX) ? view.slice(LABEL_PREFIX.length) : null;
  const labelCounts = new Map<string, number>();
  for (const t of open) for (const label of t.labels) labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);

  // ค้นหา: ชื่อ / รายละเอียด / ป้ายกำกับ / งานย่อย / ชื่อโปรเจกต์ (รวมงานที่เสร็จแล้ว)
  const q = query.trim().toLowerCase();
  const searching = q.length > 0;
  const matches = searching
    ? sorted.filter((t) =>
        [t.title, t.notes, ...t.labels, ...t.subtasks.map((s) => s.title), projectName(t.project) ?? ""].some(
          (field) => field.toLowerCase().includes(q),
        ),
      )
    : [];

  const nav = [
    { id: "inbox", label: tr("view.inbox"), count: inbox.length },
    { id: "today", label: tr("view.today"), count: overdue.length + dueToday.length },
    { id: "upcoming", label: tr("view.upcoming"), count: upcoming.length },
    { id: "done", label: tr("view.done"), count: 0 },
  ];

  const list = (items: Task[], showProject = true) => (
    <ul>
      {items.map((t) => (
        <TaskRow
          key={t.id}
          task={t}
          today={today}
          tomorrow={tomorrow}
          projectName={showProject && t.project !== INBOX ? projectName(t.project) : undefined}
          onToggle={() => completeTask(t)}
          onOpen={() => setEditingId(t.id)}
        />
      ))}
    </ul>
  );

  const section = (title: string, items: Task[], showProject = true) =>
    items.length ? (
      <section key={title} className="flex flex-col gap-1">
        <h2 className="border-b-2 border-indigo pb-1 font-label text-sm uppercase tracking-wide">
          {title} <span className="opacity-60">{items.length}</span>
        </h2>
        {list(items, showProject)}
      </section>
    ) : null;

  // กลุ่มงานตามวัน สำหรับ Upcoming
  const byDate = new Map<string, Task[]>();
  for (const t of upcoming) byDate.set(t.due!, [...(byDate.get(t.due!) ?? []), t]);

  let title = tr("view.inbox");
  let subtitle = "";
  let body: React.ReactNode;
  let empty = "";

  if (searching) {
    title = tr("search.results");
    subtitle = tr("search.count", { n: matches.length });
    empty = tr("search.none", { q: query.trim() });
    body = list(matches);
  } else if (labelName !== null) {
    title = `@${labelName}`;
    empty = tr("empty.label");
    body = list(open.filter((t) => t.labels.includes(labelName)));
  } else if (activeView === "today") {
    title = tr("view.today");
    subtitle = formatDayFull(today);
    empty = tr("empty.today");
    body = (
      <>
        {section(tr("view.overdue"), overdue)}
        {section(tr("view.today"), dueToday)}
      </>
    );
  } else if (activeView === "upcoming") {
    title = tr("view.upcoming");
    empty = tr("empty.upcoming");
    body = (
      <>
        {section(tr("view.overdue"), overdue)}
        {[...byDate.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, items]) => section(formatDayFull(date), items))}
      </>
    );
  } else if (activeView === "done") {
    title = tr("view.done");
    empty = tr("empty.done");
    body = done.length ? list(done) : null;
  } else if (project) {
    title = project.name;
    empty = tr("empty.project");
    body = list(open.filter((t) => t.project === project.id), false);
  } else {
    title = tr("view.inbox");
    empty = tr("empty.inbox");
    body = list(inbox);
  }

  const hasContent = searching
    ? matches.length > 0
    : labelName !== null
      ? open.some((t) => t.labels.includes(labelName))
      : activeView === "today"
      ? overdue.length + dueToday.length > 0
      : activeView === "upcoming"
        ? overdue.length + upcoming.length > 0
        : activeView === "done"
          ? done.length > 0
          : project
            ? open.some((t) => t.project === project.id)
            : inbox.length > 0;

  const navButton = (id: string, label: string, count: number) => (
    <button
      key={id}
      type="button"
      onClick={() => {
        setQuery("");
        setView(id);
      }}
      aria-current={!searching && activeView === id ? "page" : undefined}
      className={`flex shrink-0 items-center justify-between gap-3 rounded-full px-5 py-2.5 font-label text-base uppercase tracking-wide transition-colors ${
        !searching && activeView === id ? "bg-indigo text-cream" : "hover:bg-indigo/10"
      }`}
    >
      <span>{label}</span>
      {count > 0 ? <span className="opacity-70">{count}</span> : null}
    </button>
  );

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 md:grid-cols-[17rem_1fr]">
      <aside className="flex flex-col gap-4">
        <div className="relative">
          <svg
            viewBox="0 0 24 24"
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 opacity-70"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder={tr("search.placeholder")}
            aria-label={tr("search.aria")}
            className="w-full rounded-full border-2 border-indigo bg-transparent py-2.5 pl-11 pr-11 text-base outline-none placeholder:text-indigo/50 focus:bg-cream-dark"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={tr("search.clear")}
              className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-xl leading-none hover:bg-cream-dark"
            >
              ×
            </button>
          ) : null}
        </div>

        <nav aria-label={tr("view.nav")} className="flex gap-1 overflow-x-auto md:flex-col">
          {nav.map((n) => navButton(n.id, n.label, n.count))}
        </nav>

        <div className="flex flex-col gap-1 border-t-2 border-indigo pt-4">
          <div className="flex items-center justify-between px-4 font-label text-xs uppercase tracking-wide">
            <span>{tr("view.projects")}</span>
            <button
              type="button"
              onClick={() => setAddingProject((v) => !v)}
              aria-label={tr("proj.add")}
              className="rounded-full px-2 text-base leading-none hover:bg-indigo/10"
            >
              +
            </button>
          </div>
          {addingProject ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const id = addProject(projectDraft);
                setProjectDraft("");
                setAddingProject(false);
                if (id) setView(PROJECT_PREFIX + id);
              }}
              className="px-1"
            >
              <input
                autoFocus
                value={projectDraft}
                onChange={(e) => setProjectDraft(e.target.value)}
                placeholder={tr("proj.namePlaceholder")}
                aria-label={tr("proj.nameAria")}
                className="w-full rounded-lg border-2 border-indigo bg-transparent px-3 py-1.5 text-sm outline-none placeholder:text-indigo/50"
              />
            </form>
          ) : null}
          <div className="flex gap-1 overflow-x-auto md:flex-col">
            {projects.map((p) =>
              navButton(
                PROJECT_PREFIX + p.id,
                `# ${p.name}`,
                open.filter((t) => t.project === p.id).length,
              ),
            )}
          </div>
          {projects.length === 0 && !addingProject ? (
            <p className="px-4 text-sm opacity-60">{tr("proj.hint")}</p>
          ) : null}
        </div>

        {labelCounts.size ? (
          <div className="flex flex-col gap-1 border-t-2 border-indigo pt-4">
            <div className="px-4 font-label text-xs uppercase tracking-wide">{tr("view.labels")}</div>
            <div className="flex gap-1 overflow-x-auto md:flex-col">
              {[...labelCounts.entries()]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([label, count]) => navButton(LABEL_PREFIX + label, `@${label}`, count))}
            </div>
          </div>
        ) : null}
      </aside>

      <section className="flex min-w-0 flex-col gap-6" aria-label={title}>
        <header className="flex items-end justify-between gap-4">
          <div>
            <h1 className="break-words font-display text-7xl lowercase leading-tight sm:text-8xl">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-2 font-label text-sm uppercase tracking-wide opacity-70">{subtitle}</p>
            ) : null}
          </div>
          {project ? (
            // ยืนยันในหน้าเอง (ไม่ใช้ window.confirm เพราะถูกบล็อกในเบราว์เซอร์ที่ฝังในแอป ทำให้กดแล้วไม่เกิดอะไร)
            confirmDeleteId === project.id ? (
              <div className="flex shrink-0 flex-col items-end gap-2 text-right">
                <p className="max-w-56 text-sm">
                  {tr("proj.confirmText", { name: project.name })}
                </p>
                <div className="flex gap-2 font-label text-xs uppercase tracking-wide">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="rounded-full border-2 border-indigo px-4 py-1.5 transition-colors hover:bg-indigo hover:text-cream"
                  >
                    {tr("ed.cancel")}
                  </button>
                  <button
                    type="button"
                    autoFocus
                    onClick={() => {
                      deleteProject(project.id);
                      setConfirmDeleteId(null);
                      setView("inbox");
                    }}
                    className="rounded-full bg-indigo px-4 py-1.5 text-cream transition-opacity hover:opacity-85"
                  >
                    {tr("proj.confirmDelete")}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(project.id)}
                className="shrink-0 rounded-full border-2 border-indigo px-4 py-1.5 font-label text-xs uppercase tracking-wide transition-colors hover:bg-indigo hover:text-cream"
              >
                {tr("proj.delete")}
              </button>
            )
          ) : null}
        </header>

        {activeView !== "done" && !searching ? (
          <QuickAdd
            key={activeView}
            today={today}
            projects={projects}
            defaultProject={project?.id ?? INBOX}
            defaultDue={activeView === "today" ? today : null}
            onAdd={addTask}
          />
        ) : null}

        {hasContent ? (
          <div className="flex flex-col gap-6">{body}</div>
        ) : (
          <p className="py-10 text-center opacity-60">{empty}</p>
        )}
      </section>

      {justDone ? (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 sm:bottom-6 z-50 flex max-w-[92vw] -translate-x-1/2 items-center gap-4 rounded-full bg-indigo px-5 py-3 text-cream shadow-lg"
        >
          <span className="truncate">{tr("toast.done", { title: justDone.title })}</span>
          <button
            type="button"
            onClick={() => {
              justDone.undo();
              clearTimeout(undoTimer.current);
              setJustDone(null);
            }}
            className="shrink-0 font-label text-sm uppercase tracking-wide underline underline-offset-4"
          >
            {tr("toast.undo")}
          </button>
        </div>
      ) : null}

      {editing ? (
        <TaskDetail key={editing.id} userKey={userKey} taskId={editing.id} onClose={() => setEditingId(null)} />
      ) : null}
    </div>
  );
}

export function TasksSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 md:grid-cols-[17rem_1fr]" aria-busy="true">
      <div className="h-40 animate-pulse rounded-xl bg-indigo/10" />
      <div className="flex flex-col gap-6">
        <div className="h-16 w-1/2 animate-pulse rounded-xl bg-indigo/10" />
        <div className="h-28 animate-pulse rounded-xl bg-indigo/10" />
        <div className="h-64 animate-pulse rounded-xl bg-indigo/10" />
      </div>
    </div>
  );
}
