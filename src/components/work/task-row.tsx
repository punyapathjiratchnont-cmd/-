import { Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/team-ui";
import { QuickDone } from "@/components/work/quick-done";
import { STATUS, TEXT } from "@/lib/th";
import { daysLate, dueText, STATUS_TONE, type TeamTask } from "@/lib/work";

/** แถวงานตาม Figma (M1/M5): แถบสีสถานะ ชื่อ ข้อมูลกำกับ และอวาตาร์หรือปุ่มทางขวา */
export function TaskRow({
  task,
  today,
  names,
  colors,
  progress,
  project,
  action,
  me,
}: {
  task: TeamTask;
  today: string;
  names: Record<string, string>;
  colors?: Record<string, string>;
  progress?: { done: number; total: number };
  project?: string;
  action?: ReactNode;
  /** ใส่เมื่อให้เจ้าของติ๊กจบงานจากแถวได้ */
  me?: string;
}) {
  const tone = STATUS_TONE[task.status];
  const late = daysLate(task, today);
  const owner = task.owner_id ? (names[task.owner_id] ?? TEXT.member) : null;

  return (
    <div className={`flex items-stretch ${late ? "bg-danger-soft" : "bg-surface"}`}>
      <span className={`w-[5px] shrink-0 ${tone.rail}`} />
      {me && task.owner_id === me && task.task_type === "single" && (task.status === "todo" || task.status === "doing") ? (
        <QuickDone id={task.id} status={task.status} title={task.title} review={Boolean(task.reviewer_id)} repeat={Boolean(task.repeat && task.due_date)} />
      ) : null}
      <Link href={`/task/${task.id}`} data-row className="min-w-0 flex-1 px-3 py-3 hover:bg-brand-soft focus-visible:bg-brand-soft">
        <p className={`truncate text-[15px] font-semibold ${task.status === "done" ? "text-ink-3 line-through" : ""}`}>
          {task.title}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-[12px] text-ink-2">
          <span className={`font-semibold ${tone.text}`}>{STATUS[task.status]}</span>
          <span>{dueText(task, today)}</span>
          {late ? <span className="font-semibold text-danger">{TEXT.late(late)}</span> : null}
          {task.priority === 1 ? <span className="font-semibold text-danger">{TEXT.highPriority}</span> : null}
          {task.is_blocked ? <span className="font-semibold text-danger">{TEXT.blocked}</span> : null}
          {task.task_type !== "single" ? (
            <span className="inline-flex items-center gap-1 font-semibold text-brand">
              <Users aria-hidden="true" className="size-3.5" />
              {TEXT.shared}
            </span>
          ) : null}
          {progress ? <span>{task.task_type === "single" ? TEXT.subtaskProgress : TEXT.progress}{progress.done}/{progress.total}</span> : null}
          {project ? <span>· {project}</span> : null}
          {task.labels.map((l) => (
            <span key={l}>@{l}</span>
          ))}
        </p>
      </Link>
      <div className="flex shrink-0 items-center px-3">
        {action ?? (owner ? <span title={owner}><Avatar name={owner} color={colors?.[task.owner_id!]} /></span> : null)}
      </div>
    </div>
  );
}
