import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/team-ui";
import { dueText, PRIORITY_LABEL, STATUS_LABEL, STATUS_TONE, type TeamTask } from "@/lib/work";

/** แถวงานตาม Figma (M1/M5): แถบสีสถานะ ชื่อ ข้อมูลกำกับ และอวาตาร์หรือปุ่มทางขวา */
export function TaskRow({
  task,
  today,
  names,
  project,
  action,
}: {
  task: TeamTask;
  today: string;
  names: Record<string, string>;
  project?: string;
  action?: ReactNode;
}) {
  const tone = STATUS_TONE[task.status];
  const late = task.status !== "done" && task.due_date !== null && task.due_date < today;
  const owner = task.owner_id ? (names[task.owner_id] ?? "สมาชิก") : null;

  return (
    <div className="flex items-stretch bg-surface">
      <span className={`w-[5px] shrink-0 ${tone.rail}`} />
      <Link href={`/task/${task.id}`} className="min-w-0 flex-1 px-3 py-3 hover:bg-brand-soft">
        <p className={`truncate text-[15px] font-semibold ${task.status === "done" ? "text-ink-3 line-through" : ""}`}>
          {task.title}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-[12px] text-ink-2">
          <span className={`font-semibold ${tone.text}`}>{STATUS_LABEL[task.status]}</span>
          <span className={late ? "font-semibold text-danger" : ""}>{dueText(task, today)}</span>
          {task.priority < 4 ? <span className="font-semibold text-danger">{PRIORITY_LABEL[task.priority]}</span> : null}
          {task.is_blocked ? <span className="font-semibold text-danger">ติดขัด</span> : null}
          {project ? <span>· {project}</span> : null}
          {task.labels.map((l) => (
            <span key={l}>@{l}</span>
          ))}
        </p>
      </Link>
      <div className="flex shrink-0 items-center px-3">
        {action ?? (owner ? <span title={owner}><Avatar name={owner} seed={task.owner_id!} /></span> : null)}
      </div>
    </div>
  );
}
