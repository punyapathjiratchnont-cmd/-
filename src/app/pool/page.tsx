import { NewTaskForm } from "@/components/work/new-task-form";
import { ShowMore } from "@/components/work/show-more";
import { ClaimButton } from "@/components/work/respond-actions";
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
      <ShowMore
        items={pool.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            today={today}
            names={names}
            progress={progress[task.id]}
            project={projects.find((p) => p.id === task.project_id)?.name}
            action={<ClaimButton id={task.id} />}
          />
        ))}
      />
      <p className="text-center text-[13px] text-ink-2">
        {pool.length ? "ทุกคนหยิบงานได้ ไม่ต้องรออนุมัติ" : "กองกลางว่าง"}
      </p>
    </>
  );
}
