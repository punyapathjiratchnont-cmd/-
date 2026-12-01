"use client";

import Link from "next/link";
import { groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { PostponeAnswer, RespondButtons } from "@/components/work/respond-actions";
import { TaskRow } from "@/components/work/task-row";
import { SECTION, TEXT } from "@/lib/th";
import { compareWork, formatDay, type TeamTask, type WorkProject } from "@/lib/work";

/**
 * เรื่องที่รอฉันตอบ บนสุดของหน้า (M1): การ์ดสีเหลือง รับงาน/ขอเลื่อน/ปฏิเสธ,
 * งานที่รอฉันตรวจ และคำขอเลื่อนที่รอฉัน (ผู้มอบ) ตอบ
 */
export function AttentionCards({
  tasks,
  me,
  today,
  names,
  colors,
  progress,
  projects,
}: {
  tasks: TeamTask[];
  me: string;
  today: string;
  names: Record<string, string>;
  colors: Record<string, string>;
  progress: Record<string, { done: number; total: number }>;
  projects: WorkProject[];
}) {
  const waiting = tasks.filter((t) => t.owner_id === me && t.status === "pending").sort(compareWork);
  const toReview = tasks.filter((t) => t.status === "review" && t.reviewer_id === me).sort(compareWork);
  const postpones = tasks.filter((t) => t.status === "pending" && t.assigned_by === me && t.proposed_due_date);
  const projectName = (id: string) => {
    const p = projects.find((x) => x.id === id);
    return p && !p.is_inbox ? p.name : undefined;
  };
  if (!waiting.length && !toReview.length && !postpones.length) return null;

  return (
    <div className="flex flex-col gap-4">
      {waiting.length ? (
        <section className="ui-fade-up flex flex-col gap-3 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <h2 className={sectionTitleClass}>{SECTION.waiting(waiting.length)}</h2>
          {waiting.map((task) => (
            <div key={task.id} className="flex flex-col gap-2 rounded-[12px] bg-surface p-3.5">
              <Link href={`/task/${task.id}`} className="text-[15px] font-semibold hover:text-brand">
                {task.title}
              </Link>
              <p className="text-[13px] text-ink-2">
                {task.assigned_by ? TEXT.assignedBy(names[task.assigned_by] ?? TEXT.member) : TEXT.assignedYou}
                {task.due_date ? TEXT.dueOn(formatDay(task.due_date)) : ""}
                {task.proposed_due_date ? TEXT.youAskedPostpone(formatDay(task.proposed_due_date)) : ""}
              </p>
              <RespondButtons id={task.id} today={today} size="sm" />
            </div>
          ))}
        </section>
      ) : null}

      {toReview.length ? (
        <section className="ui-fade-up flex flex-col gap-2 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <h2 className={sectionTitleClass}>{SECTION.toReview(toReview.length)}</h2>
          <div className={groupClass}>
            {toReview.map((task) => (
              <TaskRow key={task.id} task={task} today={today} names={names} colors={colors} progress={progress[task.id]} project={projectName(task.project_id)} me={me} />
            ))}
          </div>
        </section>
      ) : null}

      {postpones.length ? (
        <section className="ui-fade-up flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
          <h2 className={sectionTitleClass}>{SECTION.postpones}</h2>
          <div className={groupClass}>
            {postpones.map((task) => (
              <div key={task.id} className={`${rowClass} flex flex-col gap-2`}>
                <Link href={`/task/${task.id}`} className="text-[15px] font-semibold hover:text-brand">
                  {task.title}
                </Link>
                <p className="text-[13px] text-ink-2">{TEXT.askedPostpone(names[task.owner_id!] ?? TEXT.member, formatDay(task.proposed_due_date!))}</p>
                <PostponeAnswer id={task.id} />
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
