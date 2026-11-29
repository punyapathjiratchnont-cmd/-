"use client";

import Link from "next/link";
import { setStatus } from "@/app/work/actions";
import { Avatar } from "@/components/team-ui";
import { ClaimButton } from "@/components/work/respond-actions";
import { patchTask, useAction } from "@/hooks/use-action";
import { TASK_TYPE, TEXT } from "@/lib/th";
import { daysLate, dueText, STATUS_LABEL, STATUS_TONE, type Status, type TeamTask } from "@/lib/work";

const COLUMNS: Status[] = ["pool", "pending", "todo", "doing", "review", "done"];
/** รอตอบรับย้ายด้วยการลากไม่ได้ ผู้รับต้องกดตอบเอง */
const movable = (status: Status) => status !== "pending" && status !== "pool";

/** บอร์ดตาม Figma (D1): ลากการ์ดข้ามคอลัมน์ได้ (บนมือถือเปลี่ยนสถานะในหน้ารายละเอียด) */
export function Board({
  tasks,
  today,
  names,
  colors,
  progress,
  me,
}: {
  tasks: TeamTask[];
  today: string;
  names: Record<string, string>;
  colors: Record<string, string>;
  progress: Record<string, { done: number; total: number }>;
  me: string;
}) {
  const shown = tasks;
  const move = useAction(setStatus, { optimistic: (qc, v) => patchTask(qc, String(v.id), { status: v.status as Status }) });

  const drop = (status: Status, id: string) => {
    const task = shown.find((t) => t.id === id);
    if (!task || task.status === status || !movable(status) || !movable(task.status)) return;
    move.mutate({ id, status });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="grid auto-cols-[minmax(180px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
        {COLUMNS.map((status) => {
          const cards = shown.filter((t) => t.status === status);
          return (
            <section
              key={status}
              aria-label={STATUS_LABEL[status]}
              onDragOver={(e) => movable(status) && e.preventDefault()}
              onDrop={(e) => drop(status, e.dataTransfer.getData("text/plain"))}
              className="flex min-h-40 flex-col gap-2.5"
            >
              <h2 className="flex items-center gap-2 px-1 text-sm font-bold">
                <span className={`size-2 rounded-full ${STATUS_TONE[status].rail}`} />
                {STATUS_LABEL[status]}
                <span className="text-[13px] font-normal text-ink-2">{cards.length}</span>
              </h2>
              {cards.map((task) => (
                <div
                  key={task.id}
                  draggable={movable(task.status)}
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", task.id)}
                  className="flex shrink-0 overflow-hidden rounded-[12px] border border-line bg-surface hover:border-brand"
                >
                  <span className={`w-1 shrink-0 ${STATUS_TONE[task.status].rail}`} />
                  <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
                    <Link href={`/task/${task.id}`} className="flex min-w-0 flex-col gap-2">
                      {task.task_type !== "single" ? (
                        <span className="inline-flex w-fit items-center rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand">
                          งานร่วม · {TASK_TYPE[task.task_type]}
                        </span>
                      ) : null}
                      <span className="break-words text-sm font-semibold hover:text-brand">{task.title}</span>
                      <span className="flex items-center justify-between gap-2 text-[12px] text-ink-2">
                        <span>
                          {dueText(task, today)}
                          {progress[task.id] ? ` · ${progress[task.id].done}/${progress[task.id].total}` : ""}
                          {daysLate(task, today) ? <span className="font-semibold text-danger"> · {TEXT.late(daysLate(task, today))}</span> : null}
                          {task.is_blocked ? <span className="font-semibold text-danger"> · {TEXT.blocked}</span> : null}
                        </span>
                        {task.owner_id ? <Avatar name={names[task.owner_id] ?? TEXT.member} color={colors[task.owner_id]} /> : null}
                      </span>
                    </Link>
                    {task.status === "pool" ? <ClaimButton id={task.id} me={me} /> : null}
                  </div>
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
