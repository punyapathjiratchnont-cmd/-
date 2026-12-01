"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { setStatus } from "@/app/work/actions";
import { Avatar } from "@/components/team-ui";
import { ClaimButton } from "@/components/work/respond-actions";
import { patchTask, useAction } from "@/hooks/use-action";
import { TASK_TYPE, TEXT } from "@/lib/th";
import { cn } from "@/lib/utils";
import { daysLate, dueText, STATUS_LABEL, STATUS_TONE, type Status, type TeamTask } from "@/lib/work";

const COLUMNS: Status[] = ["pool", "pending", "todo", "doing", "review", "done"];
/** รอตอบรับย้ายด้วยการลากไม่ได้ ผู้รับต้องกดตอบเอง */
const movable = (status: Status) => status !== "pending" && status !== "pool";

/**
 * บอร์ดตาม Figma (D1): จอใหญ่เป็นคอลัมน์ ลากการ์ดข้ามคอลัมน์ได้
 * มือถือเรียงกลุ่มสถานะลงมา พับได้ ซ่อนกลุ่มว่าง (เปลี่ยนสถานะในหน้ารายละเอียด) — ไม่ต้องปัดข้าง
 */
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
  // กลุ่มที่พับไว้บนมือถือ (งานที่เสร็จแล้วพับตั้งแต่แรก)
  const [folded, setFolded] = useState<Status[]>(["done"]);
  const move = useAction(setStatus, { optimistic: (qc, v) => patchTask(qc, String(v.id), { status: v.status as Status }) });

  const drop = (status: Status, id: string) => {
    const task = shown.find((t) => t.id === id);
    if (!task || task.status === status || !movable(status) || !movable(task.status)) return;
    move.mutate({ id, status });
  };

  return (
    <div className="flex flex-col gap-2">
      {shown.length ? null : <p className="text-sm text-ink-2 md:hidden">{TEXT.noTasksFilter}</p>}
      <div className="flex flex-col gap-3 md:grid md:grid-cols-3 md:items-start xl:grid-cols-6">
        {COLUMNS.map((status) => {
          const cards = shown.filter((t) => t.status === status);
          const closed = folded.includes(status);
          return (
            <section
              key={status}
              aria-label={STATUS_LABEL[status]}
              onDragOver={(e) => movable(status) && e.preventDefault()}
              onDrop={(e) => drop(status, e.dataTransfer.getData("text/plain"))}
              className={cn("flex min-w-0 flex-col gap-2.5 md:min-h-40", !cards.length && "max-md:hidden")}
            >
              <h2 className="text-sm font-bold">
                <button
                  type="button"
                  aria-expanded={!closed}
                  onClick={() => setFolded((list) => (closed ? list.filter((s) => s !== status) : [...list, status]))}
                  className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-line bg-surface px-3 text-left md:pointer-events-none md:min-h-0 md:border-0 md:bg-transparent md:px-1"
                >
                  <span className={`size-2 rounded-full ${STATUS_TONE[status].rail}`} />
                  {STATUS_LABEL[status]}
                  <span className="text-[13px] font-normal text-ink-2">{cards.length}</span>
                  <ChevronDown aria-hidden="true" className={cn("ml-auto size-4 text-ink-2 transition-transform md:hidden", closed && "-rotate-90")} />
                </button>
              </h2>
              {cards.map((task) => (
                <div
                  key={task.id}
                  draggable={movable(task.status)}
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", task.id)}
                  className={cn("flex shrink-0 overflow-hidden rounded-[12px] border border-line bg-surface hover:border-brand", closed && "max-md:hidden")}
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
