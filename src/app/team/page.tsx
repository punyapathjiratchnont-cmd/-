import Link from "next/link";
import { offerHelp, resolveHelp } from "@/app/work/actions";
import { ActionForm } from "@/components/form-ui";
import { buttonClass, secondaryButtonClass } from "@/components/ui-classes";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { TaskRow } from "@/components/work/task-row";
import { NeedProject, TodayLabel, WorkShell } from "@/components/work/work-shell";
import { createClient } from "@/lib/supabase/server";
import { todayKey } from "@/lib/work";
import { loadWork } from "@/lib/work-data";

export const metadata = { title: "ทีมวันนี้ | Calender" };


export default function TeamTodayPage(props: PageProps<"/team">) {
  return (
    <WorkShell title="ทีมวันนี้" subtitle={<TodayLabel />}>
      <TeamToday searchParams={props.searchParams} />
    </WorkShell>
  );
}

type Update = { user_id: string; today: string; blockers: string; away: boolean };
type Help = { id: string; task_id: string | null; requested_by: string | null; note: string; created_at: string };

async function TeamToday({ searchParams }: { searchParams: PageProps<"/team">["searchParams"] }) {
  const { team: wanted } = await searchParams;
  const { user, teams, members, tasks, names, colors, progress } = await loadWork("/team");
  if (!teams.length) return <NeedProject />;
  const team = teams.find((t) => t.id === wanted) ?? teams[0];
  const today = todayKey();
  const supabase = await createClient();
  const [updates, helps] = await Promise.all([
    supabase.from("daily_updates").select("user_id, today, blockers, away").eq("team_id", team.id).eq("date", today),
    supabase.from("help_requests").select("id, task_id, requested_by, note, created_at").eq("team_id", team.id).eq("resolved", false).order("created_at"),
  ]);
  if (updates.error || helps.error) throw new Error("โหลดภาพรวมทีมไม่สำเร็จ");

  const people = members.filter((m) => m.team_id === team.id);
  const byUser = new Map((updates.data as Update[]).map((u) => [u.user_id, u]));
  const sent = people.filter((p) => byUser.has(p.user_id) && !byUser.get(p.user_id)!.away).length;
  const away = people.filter((p) => byUser.get(p.user_id)?.away).length;
  const requests = helps.data as Help[];
  const taskTitle = (taskId: string | null) => tasks.find((t) => t.id === taskId)?.title;
  const blocked = tasks.filter(
    (t) => t.is_blocked && t.status !== "done" && !requests.some((r) => r.task_id === t.id) && people.some((p) => p.user_id === t.owner_id),
  );

  const stat = "flex flex-1 flex-col rounded-2xl p-3.5";
  return (
    <>
      <nav className="flex flex-wrap gap-2 text-[13px] font-semibold" aria-label="ไปต่อ">
        {teams.length > 1
          ? teams.map((t) => (
              <Link key={t.id} href={`/team?team=${t.id}`} className={`rounded-full px-3.5 py-1.5 ${t.id === team.id ? "bg-brand text-white" : "bg-surface text-ink-2"}`}>{t.name}</Link>
            ))
          : null}
        <Link href="/board" className="rounded-full bg-surface px-3.5 py-1.5 text-ink-2">บอร์ดทีม</Link>
        <Link href="/pool" className="rounded-full bg-surface px-3.5 py-1.5 text-ink-2">กองกลาง</Link>
        <Link href={`/teams/${team.id}`} className="rounded-full bg-surface px-3.5 py-1.5 text-ink-2">จัดการทีม</Link>
      </nav>

      <div className="flex gap-2">
        <div className={`${stat} bg-done-soft text-done`}>
          <span className="text-[26px] font-bold leading-[38px]">{sent}/{people.length - away}</span>
          <span className="text-[12px] font-medium">ส่งอัปเดตแล้ว</span>
        </div>
        <div className={`${stat} bg-danger-soft text-danger`}>
          <span className="text-[26px] font-bold leading-[38px]">{requests.length + blocked.length}</span>
          <span className="text-[12px] font-medium">ติดขัด</span>
        </div>
        <div className={`${stat} bg-todo-soft text-todo`}>
          <span className="text-[26px] font-bold leading-[38px]">{away}</span>
          <span className="text-[12px] font-medium">ลา</span>
        </div>
      </div>

      {requests.map((r) => (
        <section key={r.id} className="flex flex-col gap-2.5 rounded-2xl border-2 border-danger bg-surface p-4">
          <p className="text-[13px] font-semibold text-danger">ต้องการความช่วยเหลือ</p>
          <p className="break-words text-base font-bold">{r.note}</p>
          <p className="text-[13px] text-ink-2">
            {names[r.requested_by ?? ""] ?? "สมาชิก"}
            {r.task_id ? (
              <> · งาน: <Link href={`/task/${r.task_id}`} className="underline">{taskTitle(r.task_id) ?? "เปิดงาน"}</Link></>
            ) : null}
          </p>
          {r.requested_by === user.id ? (
            <ActionForm action={resolveHelp}>
              <input type="hidden" name="id" value={r.id} />
              <button type="submit" className={`${secondaryButtonClass} w-full`}>ได้แล้ว ปิดคำขอ</button>
            </ActionForm>
          ) : (
            <ActionForm action={offerHelp}>
              <input type="hidden" name="id" value={r.id} />
              <button type="submit" className={`${buttonClass} w-full`}>ฉันช่วยได้</button>
            </ActionForm>
          )}
        </section>
      ))}

      {blocked.length ? (
        <section className="flex flex-col gap-2">
          <h2 className={sectionTitleClass}>งานที่ติดธงติดขัด</h2>
          <div className={groupClass}>
            {blocked.map((t) => (
              <TaskRow key={t.id} task={t} today={today} names={names} colors={colors} progress={progress[t.id]} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className={sectionTitleClass}>สมาชิก</h2>
        <div className={groupClass}>
          {people.map((p) => {
            const u = byUser.get(p.user_id);
            const count = tasks.filter((t) => t.owner_id === p.user_id && t.status !== "done" && t.due_date === today).length;
            const [line, tone] = !u
              ? ["ยังไม่ได้อัปเดต", "text-pending"]
              : u.away
                ? ["ลาวันนี้", "text-todo"]
                : u.blockers
                  ? [`ส่งแล้ว · ติดขัด: ${u.blockers}`, "text-danger"]
                  : [`ส่งแล้ว · วันนี้ ${count} งาน`, "text-done"];
            return (
              <details key={p.user_id} className={`${rowClass} group`}>
                <summary className="flex cursor-pointer list-none items-center gap-3">
                  <Avatar name={p.name} color={colors[p.user_id]} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{p.name}{p.user_id === user.id ? " (ฉัน)" : ""}</span>
                    <span className={`block truncate text-[13px] ${tone}`}>{line}</span>
                  </span>
                  <span aria-hidden="true" className="text-ink-3 transition-transform group-open:rotate-90">›</span>
                </summary>
                {u && !u.away && u.today ? <p className="mt-2 whitespace-pre-wrap pl-[50px] text-sm">{u.today}</p> : null}
              </details>
            );
          })}
        </div>
      </section>
      <Link href="/daily" className={`${buttonClass} w-full`}>อัปเดตของฉัน</Link>
    </>
  );
}
