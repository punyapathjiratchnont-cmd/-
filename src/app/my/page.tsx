import { answerPostpone, respondTask } from "@/app/work/actions";
import { ActionForm, buttonClass, inputClass, secondaryButtonClass } from "@/components/form-ui";
import { groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { NewTaskForm } from "@/components/work/new-task-form";
import { ShowMore } from "@/components/work/show-more";
import { TaskRow } from "@/components/work/task-row";
import { NeedProject, WorkShell } from "@/components/work/work-shell";
import { compareWork, formatDay, todayKey, type TeamTask } from "@/lib/work";
import { loadWork } from "@/lib/work-data";
import Link from "next/link";

export const metadata = { title: "งานของฉัน | Calender" };

export default function MyTasksPage() {
  return (
    <WorkShell title="งานของฉัน" subtitle="งานที่คุณรับผิดชอบทุกโปรเจกต์">
      <MyTasks />
    </WorkShell>
  );
}

async function MyTasks() {
  const { user, projects, members, tasks, names, colors, progress, participants } = await loadWork();
  if (!projects.length) return <NeedProject />;

  const today = todayKey();
  const mine = tasks.filter((t) => t.owner_id === user.id).sort(compareWork);
  const waiting = mine.filter((t) => t.status === "pending");
  const postpones = tasks.filter((t) => t.status === "pending" && t.assigned_by === user.id && t.proposed_due_date);
  const open = mine.filter((t) => t.status !== "pending" && t.status !== "done");
  const toReview = tasks.filter((t) => t.status === "review" && t.reviewer_id === user.id);
  const joined = tasks.filter(
    (t) => t.status !== "done" && t.owner_id !== user.id && participants.some((p) => p.task_id === t.id && p.user_id === user.id),
  );

  const groups: [string, TeamTask[]][] = [
    ["เลยกำหนด", open.filter((t) => t.due_date && t.due_date < today)],
    ["วันนี้", open.filter((t) => t.due_date === today)],
    ["ต่อไป", open.filter((t) => t.due_date && t.due_date > today)],
    ["ไม่มีกำหนด", open.filter((t) => !t.due_date)],
    ["เสร็จแล้ว", mine.filter((t) => t.status === "done")],
  ];
  const projectName = (id: string) => projects.find((p) => p.id === id)?.name;

  return (
    <>
      {waiting.length ? (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <h2 className={sectionTitleClass}>รอคุณตอบรับ ({waiting.length})</h2>
          {waiting.map((task) => (
            <div key={task.id} className="flex flex-col gap-2 rounded-[12px] bg-surface p-3.5">
              <Link href={`/task/${task.id}`} className="text-[15px] font-semibold hover:text-brand">{task.title}</Link>
              <p className="text-[13px] text-ink-2">
                {task.assigned_by ? `${names[task.assigned_by] ?? "สมาชิก"} มอบหมายให้` : "มอบหมายให้คุณ"}
                {task.due_date ? ` · ส่ง ${formatDay(task.due_date)}` : ""}
                {task.proposed_due_date ? ` · คุณขอเลื่อนเป็น ${formatDay(task.proposed_due_date)}` : ""}
              </p>
              <div className="flex flex-wrap items-start gap-2">
                <ActionForm action={respondTask}>
                  <input type="hidden" name="id" value={task.id} />
                  <input type="hidden" name="action" value="accept" />
                  <button type="submit" className={buttonClass}>รับงาน</button>
                </ActionForm>
                <Link href={`/task/${task.id}`} className={secondaryButtonClass}>ขอเลื่อน / ปฏิเสธ</Link>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {toReview.length ? (
        <section className="flex flex-col gap-2 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <h2 className={sectionTitleClass}>รอคุณตรวจ ({toReview.length})</h2>
          <div className={groupClass}>
            {toReview.map((task) => (
              <TaskRow key={task.id} task={task} today={today} names={names} colors={colors} progress={progress[task.id]} />
            ))}
          </div>
        </section>
      ) : null}

      <NewTaskForm projects={projects} members={members} me={user.id} defaultOwner="me" />

      {postpones.length ? (
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>เพื่อนขอเลื่อนวัน</h2>
          <div className={groupClass}>
            {postpones.map((task) => (
              <div key={task.id} className={`${rowClass} flex flex-col gap-2`}>
                <p className="text-[15px] font-semibold">{task.title}</p>
                <p className="text-[13px] text-ink-2">
                  {names[task.owner_id!] ?? "สมาชิก"} ขอเลื่อนเป็น {formatDay(task.proposed_due_date!)}
                </p>
                <div className="flex flex-col gap-2">
                  <ActionForm action={answerPostpone}>
                    <input type="hidden" name="id" value={task.id} />
                    <input type="hidden" name="accept" value="true" />
                    <button type="submit" className={buttonClass}>ยอมรับวันใหม่</button>
                  </ActionForm>
                  <ActionForm action={answerPostpone} className="flex flex-wrap gap-2">
                    <input type="hidden" name="id" value={task.id} />
                    <input type="hidden" name="accept" value="false" />
                    <input type="date" name="date" required aria-label="วันที่เสนอกลับ" className={`${inputClass} !w-auto`} />
                    <button type="submit" className={secondaryButtonClass}>เสนอวันนี้แทน</button>
                  </ActionForm>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {joined.length ? (
        <section className="flex flex-col gap-2">
          <h2 className={`${sectionTitleClass} flex justify-between`}>
            งานที่ร่วมทำหรือช่วย
            <span className="text-[13px] font-normal text-ink-2">{joined.length} งาน</span>
          </h2>
          <div className={groupClass}>
            {joined.map((task) => (
              <TaskRow key={task.id} task={task} today={today} names={names} colors={colors} progress={progress[task.id]} project={projectName(task.project_id)} />
            ))}
          </div>
        </section>
      ) : null}

      {groups.map(([label, list]) =>
        list.length ? (
          <section key={label} className="flex flex-col gap-2">
            <h2 className={`${sectionTitleClass} flex justify-between`}>
              {label}
              <span className="text-[13px] font-normal text-ink-2">{list.length} งาน</span>
            </h2>
            <ShowMore
              items={list.map((task) => (
                <TaskRow key={task.id} task={task} today={today} names={names} progress={progress[task.id]} project={projectName(task.project_id)} me={user.id} />
              ))}
            />
          </section>
        ) : null,
      )}

      {!waiting.length && !toReview.length && !open.some((t) => t.due_date && t.due_date <= today) ? (
        <p className="text-sm text-ink-2">
          ยังไม่มีงานวันนี้ ลองหยิบจาก<Link href="/pool" className="font-semibold text-brand underline">กองกลาง</Link>
        </p>
      ) : null}
    </>
  );
}
