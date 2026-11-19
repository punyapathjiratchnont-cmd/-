"use client";

import { useT } from "@/hooks/use-settings";
import { formatDay } from "@/lib/date";
import type { Priority, Task } from "@/lib/tasks";

// ความสำคัญแสดงด้วยความหนาของวงและความเข้มของพื้น (ใช้แค่สีในพาเลตต์ของเรา) + ป้าย P1–P3
const RING: Record<Priority, string> = {
  1: "border-[3px] border-indigo bg-indigo/25",
  2: "border-2 border-indigo bg-indigo/15",
  3: "border-2 border-indigo/70 bg-indigo/5",
  4: "border-2 border-indigo/50",
};

export function TaskCheckbox({ task, onToggle }: { task: Task; onToggle: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={task.done}
      aria-label={t(task.done ? "task.undoneAria" : "task.doneAria", { title: task.title })}
      onClick={onToggle}
      className={`group flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors ${
        task.done ? "border-2 border-indigo bg-indigo" : RING[task.priority]
      }`}
    >
      <svg
        viewBox="0 0 12 12"
        className={`h-3.5 w-3.5 text-cream ${task.done ? "" : "opacity-0 group-hover:opacity-100 group-hover:text-indigo"}`}
        aria-hidden="true"
      >
        <path d="M2.5 6.5l2.5 2.5 4.5-5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    </button>
  );
}

function dueLabel(due: string, today: string, tomorrow: string, t: ReturnType<typeof useT>): string {
  if (due === today) return t("task.today");
  if (due === tomorrow) return t("task.tomorrow");
  return formatDay(due);
}

/** ธงบอกความสำคัญ: P1 ทึบ → P4 โครงเส้นเฉย ๆ */
export function PriorityFlag({ priority, className = "h-5 w-5" }: { priority: Priority; className?: string }) {
  const fill = { 1: 1, 2: 0.6, 3: 0.3, 4: 0 }[priority];
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 21V4M5 4h12l-2.5 4L17 12H5" fill="currentColor" fillOpacity={fill} />
    </svg>
  );
}

/** ชิปเล็ก ๆ บอกสถานะของงาน (เวลา ทำซ้ำ งานย่อย รูป ป้ายกำกับ) ใช้ทั้งในรายการงานและใต้ปฏิทิน */
export function TaskMeta({
  task,
  today,
  tomorrow,
  projectName,
  showDue = true,
}: {
  task: Task;
  today: string;
  tomorrow: string;
  projectName?: string;
  showDue?: boolean;
}) {
  const t = useT();
  const overdue = !!task.due && task.due < today && !task.done;
  const doneSubs = task.subtasks.filter((s) => s.done).length;
  const chip = "rounded-full border border-indigo px-2 py-0.5";
  return (
    <div className="flex flex-wrap items-center gap-2 font-label text-sm uppercase tracking-wide">
      {showDue && task.due ? (
        <span className={`rounded-full px-2 py-0.5 ${overdue ? "bg-indigo text-cream" : "border border-indigo"}`}>
          {overdue ? `${t("task.overdue")} · ` : ""}
          {dueLabel(task.due, today, tomorrow, t)}
          {task.time ? ` ${task.time}` : ""}
        </span>
      ) : null}
      {!showDue && task.time ? <span className={chip}>{task.time}</span> : null}
      {task.repeat ? <span className={chip} title={t(`td.rep.${task.repeat}`)}>↻</span> : null}
      {task.subtasks.length ? (
        <span className={chip} title={t("td.subtasks")}>
          {doneSubs}/{task.subtasks.length}
        </span>
      ) : null}
      {task.images.length ? (
        <span className={chip} title={t("td.images")}>
          ▣ {task.images.length}
        </span>
      ) : null}
      {task.deadline ? (
        <span className={chip} title={t("td.deadline")}>
          ⚑ {formatDay(task.deadline)}
        </span>
      ) : null}
      {task.labels.map((label) => (
        <span key={label} className="opacity-70">
          @{label}
        </span>
      ))}
      {task.priority < 4 ? <span className={chip}>P{task.priority}</span> : null}
      {projectName ? <span className="opacity-70">#{projectName}</span> : null}
    </div>
  );
}

export function TaskRow({
  task,
  today,
  tomorrow,
  projectName,
  onToggle,
  onOpen,
}: {
  task: Task;
  today: string;
  tomorrow: string;
  projectName?: string;
  onToggle: () => void;
  onOpen: () => void;
}) {
  return (
    <li className="flex items-start gap-3 border-b border-indigo/25 py-4">
      <div className="pt-0.5">
        <TaskCheckbox task={task} onToggle={onToggle} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <button
          type="button"
          onClick={onOpen}
          className={`text-left text-lg leading-snug hover:underline ${task.done ? "line-through opacity-50" : ""}`}
        >
          {task.title}
        </button>
        {task.notes ? <p className="line-clamp-1 text-base opacity-60">{task.notes}</p> : null}
        <TaskMeta task={task} today={today} tomorrow={tomorrow} projectName={projectName} />
      </div>
    </li>
  );
}
