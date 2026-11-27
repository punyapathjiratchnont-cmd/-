import { claimTask } from "@/app/work/actions";
import { ActionForm, buttonClass } from "@/components/form-ui";
import { groupClass } from "@/components/team-ui";
import { NewTaskForm } from "@/components/work/new-task-form";
import { TaskRow } from "@/components/work/task-row";
import { NeedProject, WorkShell } from "@/components/work/work-shell";
import { compareWork, todayKey } from "@/lib/work";
import { loadWork } from "@/lib/work-data";

export const metadata = { title: "กองกลาง | Calender" };

export default function PoolPage() {
  return (
    <WorkShell title="กองกลาง" subtitle="งานที่ยังไม่มีเจ้าของ">
      <Pool />
    </WorkShell>
  );
}

async function Pool() {
  const { user, projects, members, tasks, names, progress } = await loadWork();
  if (!projects.length) return <NeedProject />;
  const today = todayKey();
  const pool = tasks.filter((t) => t.status === "pool").sort(compareWork);

  return (
    <>
      <NewTaskForm projects={projects} members={members} me={user.id} defaultOwner="pool" />
      <div className={groupClass}>
        {pool.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            today={today}
            names={names}
            progress={progress[task.id]}
            project={projects.find((p) => p.id === task.project_id)?.name}
            action={
              <ActionForm action={claimTask}>
                <input type="hidden" name="id" value={task.id} />
                <button type="submit" className={`${buttonClass} !min-h-9 !px-3 !text-[13px]`}>หยิบงานนี้</button>
              </ActionForm>
            }
          />
        ))}
      </div>
      <p className="text-center text-[13px] text-ink-2">
        {pool.length ? "ทุกคนหยิบงานได้ ไม่ต้องรออนุมัติ" : "กองกลางว่าง"}
      </p>
    </>
  );
}
