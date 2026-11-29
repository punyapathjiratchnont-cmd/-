"use client";

import Link from "next/link";
import { useState } from "react";
import { assignTask } from "@/app/work/actions";
import { inputClass } from "@/components/ui-classes";
import { NeedProject } from "@/components/work/need-project";
import { NewTaskForm } from "@/components/work/new-task-form";
import { ClaimButton } from "@/components/work/respond-actions";
import { ShowMore } from "@/components/work/show-more";
import { TaskRow } from "@/components/work/task-row";
import { patchTask, useAction } from "@/hooks/use-action";
import { useWork } from "@/hooks/use-work";
import { POOL, PRIORITY, TEXT } from "@/lib/th";
import { compareWork, todayKey, type Member, type TeamTask } from "@/lib/work";
import { cn } from "@/lib/utils";

const DAY = 24 * 60 * 60 * 1000;
/** จำนวนวันที่ค้างอยู่ในกองกลาง (ยังไม่ได้รัน SQL = ไม่รู้ = 0) */
export const poolDays = (t: Pick<TeamTask, "pool_since">) => (t.pool_since ? Math.floor((Date.now() - Date.parse(t.pool_since)) / DAY) : 0);

/** มอบงานในกองกลางให้คนในทีม → รอเขาตอบรับ */
function AssignSelect({ task, team, me }: { task: TeamTask; team: Member[]; me: string }) {
  const mutation = useAction(assignTask, { optimistic: (qc, v) => patchTask(qc, task.id, { owner_id: String(v.ownerId), status: v.ownerId === me ? "todo" : "pending" }) });
  return (
    <select
      aria-label={`${POOL.assign}: ${task.title}`}
      value=""
      disabled={mutation.isPending}
      onChange={(e) => e.target.value && mutation.mutate({ id: task.id, ownerId: e.target.value })}
      className={cn(inputClass, "w-auto max-w-36 text-sm")}
    >
      <option value="">{POOL.assign}</option>
      {team.map((m) => (
        <option key={m.user_id} value={m.user_id}>
          {m.user_id === me ? POOL.me : m.name}
        </option>
      ))}
    </select>
  );
}

/** กองกลาง (M5/D3): งานที่ไม่มีผู้รับ หยิบได้ทันที มอบให้คนอื่นได้ กรองตามโปรเจกต์ แท็ก ความสำคัญ */
export function PoolView() {
  const { me, projects, members, tasks, names, progress } = useWork();
  const [project, setProject] = useState("");
  const [label, setLabel] = useState("");
  const [priority, setPriority] = useState("");
  if (!projects.length) return <NeedProject />;

  const today = todayKey();
  const all = tasks.filter((t) => t.status === "pool");
  const labels = [...new Set(all.flatMap((t) => t.labels))].sort((a, b) => a.localeCompare(b, "th"));
  const pool = all
    .filter((t) => (!project || t.project_id === project) && (!label || t.labels.includes(label)) && (!priority || String(t.priority) === priority))
    .sort(compareWork);
  const filtered = Boolean(project || label || priority);
  const teamOf = (t: TeamTask) => {
    const teamId = projects.find((p) => p.id === t.project_id)?.team_id;
    return members.filter((m) => m.team_id === teamId);
  };

  return (
    <>
      <NewTaskForm projects={projects} members={members} me={me} defaultOwner="pool" />
      <div role="group" aria-label={POOL.filter} className="grid gap-2 sm:grid-cols-3">
        <select aria-label={POOL.project} className={inputClass} value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">{POOL.allProjects}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select aria-label={POOL.label} className={inputClass} value={label} onChange={(e) => setLabel(e.target.value)}>
          <option value="">{POOL.allLabels}</option>
          {labels.map((l) => (
            <option key={l} value={l}>
              @{l}
            </option>
          ))}
        </select>
        <select aria-label={POOL.priority} className={inputClass} value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">{POOL.allPriorities}</option>
          <option value="1">{PRIORITY[1]}</option>
          <option value="4">{PRIORITY[4]}</option>
        </select>
      </div>
      <ShowMore
        items={pool.map((task) => (
          <div key={task.id}>
            <TaskRow
              task={task}
              today={today}
              names={names}
              progress={progress[task.id]}
              project={projects.find((p) => p.id === task.project_id)?.name}
              action={
                <span className="flex items-center gap-2">
                  <AssignSelect task={task} team={teamOf(task)} me={me} />
                  <ClaimButton id={task.id} me={me} />
                </span>
              }
            />
            {poolDays(task) >= 7 ? <p className="bg-pending-soft px-4 py-1 text-[13px] font-semibold text-pending">{POOL.stale(poolDays(task))}</p> : null}
          </div>
        ))}
      />
      <p className="text-center text-[14px] text-ink-2">
        {pool.length ? TEXT.poolHint : filtered ? POOL.noMatch : TEXT.poolEmpty}
        {!pool.length && filtered ? (
          <button type="button" className="ml-2 min-h-11 font-semibold text-brand underline" onClick={() => (setProject(""), setLabel(""), setPriority(""))}>
            {POOL.clear}
          </button>
        ) : null}
      </p>
    </>
  );
}

/** แถบเตือนในภาพรวมทีม: งานค้างในกองกลางเกิน 7 วัน */
export function StalePoolBanner() {
  const { tasks } = useWork();
  const stale = tasks.filter((t) => t.status === "pool" && poolDays(t) >= 7);
  if (!stale.length) return null;
  return (
    <Link href="/pool" role="status" className="flex min-h-11 flex-wrap items-center gap-2 rounded-2xl border-2 border-attention bg-pending-soft px-4 py-3 text-[15px] font-semibold text-pending hover:underline">
      {POOL.staleBanner(stale.length)}
    </Link>
  );
}
