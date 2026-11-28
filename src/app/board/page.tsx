import Link from "next/link";
import { sectionTitleClass } from "@/components/team-ui";
import { Board } from "@/components/work/board";
import { NewTaskForm } from "@/components/work/new-task-form";
import { ShowMore } from "@/components/work/show-more";
import { TaskRow } from "@/components/work/task-row";
import { NeedProject, WorkShell } from "@/components/work/work-shell";
import { compareWork, formatDay, STATUS_LABEL, todayKey, type TeamTask } from "@/lib/work";
import { loadWork } from "@/lib/work-data";

export const metadata = { title: "บอร์ดทีม | Calender" };

export default function BoardPage(props: PageProps<"/board">) {
  return (
    <WorkShell title="บอร์ดทีม" subtitle="งานของทุกคนในทีม" wide>
      <TeamBoard searchParams={props.searchParams} />
    </WorkShell>
  );
}

const GROUPS = { status: "สถานะ", owner: "เจ้าของ", date: "วันที่" } as const;
type GroupKey = keyof typeof GROUPS;
type Query = { view: "board" | "list"; group: GroupKey; project: string; owner: string };

function href(query: Query, patch: Partial<Query>): string {
  const params = new URLSearchParams(Object.entries({ ...query, ...patch }).filter(([, v]) => v));
  return `/board?${params}`;
}

const chip = (active: boolean) =>
  `rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${active ? "bg-brand text-white" : "bg-surface text-ink-2 hover:bg-subtle"}`;

async function TeamBoard({ searchParams }: { searchParams: PageProps<"/board">["searchParams"] }) {
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const query: Query = {
    view: one("view") === "list" ? "list" : "board",
    group: Object.hasOwn(GROUPS, one("group")) ? (one("group") as GroupKey) : "status",
    project: one("project"),
    owner: one("owner"),
  };
  const { user, projects, members, tasks, names, colors, progress } = await loadWork();
  if (!projects.length) return <NeedProject />;

  const today = todayKey();
  const shown = tasks
    .filter((t) => (!query.project || t.project_id === query.project) && (!query.owner || t.owner_id === query.owner))
    .sort(compareWork);

  const groups = new Map<string, TeamTask[]>();
  if (query.view === "list") {
    const key = (t: TeamTask) =>
      query.group === "owner"
        ? t.owner_id ? (names[t.owner_id] ?? "สมาชิก") : "ยังไม่มีเจ้าของ"
        : query.group === "date"
          ? t.due_date ? formatDay(t.due_date) : "ไม่มีกำหนด"
          : STATUS_LABEL[t.status];
    const ordered = query.group === "date" ? [...shown].sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")) : shown;
    for (const task of ordered) groups.set(key(task), [...(groups.get(key(task)) ?? []), task]);
  }
  const people = [...new Map(members.map((m) => [m.user_id, m.name]))];

  return (
    <>
      <NewTaskForm projects={projects} members={members} me={user.id} defaultOwner="me" />

      <nav aria-label="ตัวกรอง" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={href(query, { view: "board" })} className={chip(query.view === "board")}>บอร์ด</Link>
          <Link href={href(query, { view: "list" })} className={chip(query.view === "list")}>ลิสต์</Link>
          {query.view === "list" ? (
            <>
              <span className="ml-2 text-[13px] text-ink-2">จัดกลุ่มตาม</span>
              {Object.entries(GROUPS).map(([key, label]) => (
                <Link key={key} href={href(query, { group: key as GroupKey })} className={chip(query.group === key)}>{label}</Link>
              ))}
            </>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={href(query, { project: "" })} className={chip(!query.project)}>ทุกโปรเจกต์</Link>
          {projects.map((p) => (
            <Link key={p.id} href={href(query, { project: p.id })} className={chip(query.project === p.id)}>{p.name}</Link>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={href(query, { owner: "" })} className={chip(!query.owner)}>ทุกคน</Link>
          {people.map(([id, name]) => (
            <Link key={id} href={href(query, { owner: id })} className={chip(query.owner === id)}>{name}</Link>
          ))}
        </div>
      </nav>

      {query.view === "board" ? (
        <>
          <Board tasks={shown.filter((t) => t.status !== "pool")} today={today} names={names} colors={colors} progress={progress} />
          <p className="text-[13px] text-ink-2">
            งานที่ยังไม่มีเจ้าของอยู่ใน <Link href="/pool" className="font-semibold text-brand underline">กองกลาง</Link>
          </p>
        </>
      ) : (
        <div className="flex max-w-3xl flex-col gap-[18px]">
          {[...groups].map(([label, list]) => (
            <section key={label} className="flex flex-col gap-2">
              <h2 className={sectionTitleClass}>{label} <span className="text-[13px] font-normal text-ink-2">{list.length}</span></h2>
              <ShowMore
                items={list.map((task) => (
                  <TaskRow me={user.id} key={task.id} task={task} today={today} names={names} colors={colors} progress={progress[task.id]} project={projects.find((p) => p.id === task.project_id)?.name} />
                ))}
              />
            </section>
          ))}
          {shown.length === 0 ? <p className="text-[13px] text-ink-2">ไม่มีงานตามตัวกรองนี้</p> : null}
        </div>
      )}
    </>
  );
}
