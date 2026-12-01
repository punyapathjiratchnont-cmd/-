"use client";

import { Check, Tag } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { markAllRead, offerHelp, resolveHelp, submitDaily } from "@/app/work/actions";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { buttonClass, inputClass } from "@/components/ui-classes";
import { ActionButton, ZForm } from "@/components/zform";
import { AttentionCards } from "@/components/work/attention";
import { Board } from "@/components/work/board";
import { NewTaskForm } from "@/components/work/new-task-form";
import { ShowMore } from "@/components/work/show-more";
import { TaskRow } from "@/components/work/task-row";
import { NeedProject } from "@/components/work/need-project";
import { useDaily, useNotifications, useTeamDay, useTodos, useWork } from "@/hooks/use-work";
import { qk, type Notification } from "@/lib/queries";
import { ACTION, FIELD, NAV, SECTION, STATUS, TEXT } from "@/lib/th";
import { dailyPrefill } from "@/lib/daily-prefill";
import { compareWork, formatDay, todayKey, type TeamTask } from "@/lib/work";

const chip = (active: boolean) =>
  `rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${active ? "bg-brand text-on-brand" : "bg-surface text-ink-2 hover:bg-subtle"}`;

// ---------------------------------------------------------------------------
// กองกลาง (M5)
// ---------------------------------------------------------------------------
// กองกลางย้ายไปอยู่ components/work/pool-view.tsx

// ---------------------------------------------------------------------------
// บอร์ด / ลิสต์ (D1, M8)
// ---------------------------------------------------------------------------
const GROUPS = { status: TEXT.groupStatus, owner: TEXT.groupOwner, date: TEXT.groupDate } as const;
type GroupKey = keyof typeof GROUPS;

export function BoardView() {
  const { me, projects, members, tasks, names, colors, progress } = useWork();
  const params = useSearchParams();
  const router = useRouter();
  if (!projects.length) return <NeedProject />;
  const q = {
    view: params.get("view") === "list" ? "list" : "board",
    group: (Object.hasOwn(GROUPS, params.get("group") ?? "") ? params.get("group") : "status") as GroupKey,
    project: params.get("project") ?? "",
    owner: params.get("owner") ?? "",
  };
  const href = (patch: Partial<typeof q>) => `/tasks/board?${new URLSearchParams(Object.entries({ ...q, ...patch }).filter(([, v]) => v))}`;
  const today = todayKey();
  const shown = tasks.filter((t) => (!q.project || t.project_id === q.project) && (!q.owner || t.owner_id === q.owner)).sort(compareWork);

  const groups = new Map<string, TeamTask[]>();
  if (q.view === "list") {
    const key = (t: TeamTask) =>
      q.group === "owner" ? (t.owner_id ? (names[t.owner_id] ?? TEXT.member) : TEXT.noOwner) : q.group === "date" ? (t.due_date ? formatDay(t.due_date) : TEXT.dueNone) : STATUS[t.status];
    const ordered = q.group === "date" ? [...shown].sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")) : shown;
    for (const task of ordered) groups.set(key(task), [...(groups.get(key(task)) ?? []), task]);
  }
  const people = [...new Map(members.map((m) => [m.user_id, m.name]))];

  return (
    <>
      <AttentionCards tasks={tasks} me={me} today={today} names={names} colors={colors} progress={progress} projects={projects} />

      <NewTaskForm projects={projects} members={members} me={me} defaultOwner="me" />
      <nav aria-label={TEXT.groupBy} className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={href({ view: "board" })} className={chip(q.view === "board")}>{TEXT.board}</Link>
          <Link href={href({ view: "list" })} className={chip(q.view === "list")}>{TEXT.list}</Link>
          {q.view === "list" ? (
            <>
              <span className="ml-2 text-[13px] text-ink-2">{TEXT.groupBy}</span>
              {Object.entries(GROUPS).map(([key, label]) => (
                <Link key={key} href={href({ group: key as GroupKey })} className={chip(q.group === key)}>{label}</Link>
              ))}
            </>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-2 md:hidden">
          <select aria-label={FIELD.project} className={inputClass} value={q.project} onChange={(e) => router.replace(href({ project: e.target.value }))}>
            <option value="">{TEXT.allProjects}</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select aria-label={FIELD.owner} className={inputClass} value={q.owner} onChange={(e) => router.replace(href({ owner: e.target.value }))}>
            <option value="">{FIELD.everyone}</option>
            {people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <div className="hidden flex-wrap gap-2 md:flex">
          <Link href={href({ project: "" })} className={chip(!q.project)}>{TEXT.allProjects}</Link>
          {projects.map((p) => <Link key={p.id} href={href({ project: p.id })} className={chip(q.project === p.id)}>{p.name}</Link>)}
        </div>
        <div className="hidden flex-wrap gap-2 md:flex">
          <Link href={href({ owner: "" })} className={chip(!q.owner)}>{FIELD.everyone}</Link>
          {people.map(([id, name]) => <Link key={id} href={href({ owner: id })} className={chip(q.owner === id)}>{name}</Link>)}
        </div>
      </nav>

      {q.view === "board" ? (
        <Board tasks={shown} today={today} names={names} colors={colors} progress={progress} me={me} />
      ) : (
        <div className="flex max-w-3xl flex-col gap-[18px]">
          {[...groups].map(([label, list]) => (
            <section key={label} className="flex flex-col gap-2">
              <h2 className={sectionTitleClass}>{label} <span className="text-[13px] font-normal text-ink-2">{list.length}</span></h2>
              <ShowMore
                items={list.map((task) => (
                  <TaskRow key={task.id} me={me} task={task} today={today} names={names} colors={colors} progress={progress[task.id]} project={projects.find((p) => p.id === task.project_id)?.name} />
                ))}
              />
            </section>
          ))}
          {shown.length === 0 ? <p className="text-[13px] text-ink-2">{TEXT.noTasksFilter}</p> : null}
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// เลือกทีม (ถ้าอยู่หลายทีม)
// ---------------------------------------------------------------------------
function TeamTabs({ base, current }: { base: string; current: string }) {
  const { teams } = useWork();
  if (teams.length < 2) return null;
  return (
    <nav className="flex flex-wrap gap-2" aria-label={NAV.teamShort}>
      {teams.map((t) => <Link key={t.id} href={`${base}?team=${t.id}`} className={chip(t.id === current)}>{t.name}</Link>)}
    </nav>
  );
}

// ---------------------------------------------------------------------------
// อัปเดตประจำวัน (M3)
// ---------------------------------------------------------------------------
export function DailyView({ teamId }: { teamId: string }) {
  const { me, tasks } = useWork();
  const todoData = useTodos();
  const existing = useDaily(teamId);
  const [taggedIds, setTaggedIds] = useState<string[]>([]);
  const today = todayKey();
  // เติมให้ล่วงหน้าจากงานจริง (แก้ได้ก่อนส่ง) — ทดสอบใน supabase/tests/daily-prefill.test.mjs
  const { yesterday: doneYesterday, today: plannedToday, blockers: blockedNow } = dailyPrefill(tasks, me, today);
  const myActiveTodos = todoData.ready
    ? todoData.todos.filter((t) => !t.done_at && t.assignees.includes(me))
    : [];
  const toggleTag = (id: string) =>
    setTaggedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <>
      <TeamTabs base="/daily" current={teamId} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {existing ? <p className="text-[13px] font-medium text-done">{TEXT.sentToday}</p> : <span />}
        <Link href="/members" className="text-[13px] font-semibold text-brand hover:underline">
          ดูรายงานอัปเดตที่หน้าสมาชิก →
        </Link>
      </div>

      {/* เลือกแท็กงานที่รับอยู่ เพื่อให้ระบบส่งอัปเดตไปคอมเมนต์ในงานนั้นด้วย */}
      <section aria-label="แท็กงานที่รับอยู่" className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
            <Tag aria-hidden="true" className="size-4 text-brand" />
            แท็กงานที่รับอยู่
            {taggedIds.length > 0 ? (
              <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand">
                เลือก {taggedIds.length} งาน
              </span>
            ) : null}
          </p>
          <span className="text-xs text-ink-3">ส่งอัปเดตแล้วจะไปบันทึกในงานที่แท็ก และขึ้นที่หน้าสมาชิกด้วย</span>
        </div>

        {myActiveTodos.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {myActiveTodos.map((t) => {
              const selected = taggedIds.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleTag(t.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                    selected
                      ? "border-brand bg-brand text-on-brand shadow-xs"
                      : "border-line bg-app/60 text-ink hover:border-brand/60 hover:bg-subtle"
                  }`}
                >
                  {selected ? <Check aria-hidden="true" className="size-3.5 stroke-[2.75]" /> : null}
                  <span className="max-w-[14rem] truncate">{t.title}</span>
                  {t.tag ? (
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${selected ? "bg-white/20 text-on-brand" : "bg-surface text-ink-2"}`}>
                      #{t.tag}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-ink-2">ยังไม่มีงานที่รับอยู่ตอนนี้ สามารถรับงานได้จากหน้า To-do list</p>
        )}
      </section>

      <ZForm
        key={teamId + JSON.stringify(existing)}
        schema="daily"
        action={submitDaily}
        hidden={{ teamId, taggedTodoIds: JSON.stringify(taggedIds) }}
        defaults={{
          away: existing?.away ?? false,
          yesterday: existing?.yesterday ?? doneYesterday,
          today: existing?.today ?? plannedToday,
          blockers: existing?.blockers ?? blockedNow,
        }}
        fields={[
          { name: "away", label: FIELD.away, type: "checkbox", className: "rounded-2xl bg-surface px-4 text-[15px] font-semibold" },
          { name: "yesterday", label: `${FIELD.yesterday} · ${FIELD.yesterdayHint}`, type: "textarea", maxLength: 2000 },
          { name: "today", label: `${FIELD.todayPlan} · ${FIELD.todayHint}`, type: "textarea", maxLength: 2000 },
          { name: "blockers", label: FIELD.blockers, placeholder: FIELD.blockersPlaceholder, hint: FIELD.blockersHint, maxLength: 1000 },
        ]}
        submit={ACTION.sendDaily}
        onDone={() => setTaggedIds([])}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// ภาพรวมทีมวันนี้ (M4)
// ---------------------------------------------------------------------------
export function TeamView({ teamId }: { teamId: string }) {
  const { me, members, tasks, names, colors, progress } = useWork();
  const { updates, helps } = useTeamDay(teamId);
  const today = todayKey();
  const people = members.filter((m) => m.team_id === teamId);
  const byUser = new Map(updates.map((u) => [u.user_id, u]));
  const away = people.filter((p) => byUser.get(p.user_id)?.away).length;
  const sent = people.filter((p) => byUser.has(p.user_id) && !byUser.get(p.user_id)!.away).length;
  const taskTitle = (id: string | null) => tasks.find((t) => t.id === id)?.title;
  const blocked = tasks.filter((t) => t.is_blocked && t.status !== "done" && !helps.some((r) => r.task_id === t.id) && people.some((p) => p.user_id === t.owner_id));
  const stat = "flex flex-1 flex-col rounded-2xl p-3.5";

  return (
    <>
      <nav className="flex flex-wrap gap-2 text-[13px] font-semibold" aria-label={NAV.main}>
        <TeamTabs base="/team" current={teamId} />
        <Link href="/board" className={chip(false)}>{NAV.board}</Link>
        <Link href="/todo" className={chip(false)}>{NAV.pool}</Link>
        <Link href={`/teams/${teamId}`} className={chip(false)}>{TEXT.manageTeam}</Link>
      </nav>

      <div className="flex gap-2">
        <div className={`${stat} bg-done-soft text-done`}>
          <span className="text-[26px] font-bold leading-[38px]">{sent}/{people.length - away}</span>
          <span className="text-[12px] font-medium">{TEXT.submitted}</span>
        </div>
        <div className={`${stat} bg-danger-soft text-danger`}>
          <span className="text-[26px] font-bold leading-[38px]">{helps.length + blocked.length}</span>
          <span className="text-[12px] font-medium">{TEXT.blockedCount}</span>
        </div>
        <div className={`${stat} bg-todo-soft text-todo`}>
          <span className="text-[26px] font-bold leading-[38px]">{away}</span>
          <span className="text-[12px] font-medium">{TEXT.away}</span>
        </div>
      </div>

      {helps.map((r) => (
        <section key={r.id} className="flex flex-col gap-2.5 rounded-2xl border-2 border-danger bg-surface p-4">
          <p className="text-[13px] font-semibold text-danger">{SECTION.needsHelp}</p>
          <p className="break-words text-base font-bold">{r.note}</p>
          <p className="text-[13px] text-ink-2">
            {names[r.requested_by ?? ""] ?? TEXT.member}
            {r.task_id ? (
              <> · {TEXT.requestTask}<Link href={`/task/${r.task_id}`} className="underline">{taskTitle(r.task_id) ?? TEXT.openTask}</Link></>
            ) : null}
          </p>
          {r.requested_by === me ? (
            <ActionButton action={resolveHelp} values={{ id: r.id }} variant="secondary">{ACTION.helpResolved}</ActionButton>
          ) : (
            <ActionButton action={offerHelp} values={{ id: r.id }} optimistic={(qc) => qc.setQueryData(qk.teamDay(teamId), { updates, helps: helps.filter((h) => h.id !== r.id) })}>
              {ACTION.helpOffer}
            </ActionButton>
          )}
        </section>
      ))}

      {blocked.length ? (
        <section className="flex flex-col gap-2">
          <h2 className={sectionTitleClass}>{SECTION.blockedTasks}</h2>
          <div className={groupClass}>
            {blocked.map((t) => <TaskRow key={t.id} task={t} today={today} names={names} colors={colors} progress={progress[t.id]} />)}
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className={sectionTitleClass}>{SECTION.teamMembers}</h2>
        <div className={groupClass}>
          {people.map((p) => {
            const u = byUser.get(p.user_id);
            const count = tasks.filter((t) => t.owner_id === p.user_id && t.status !== "done" && t.due_date === today).length;
            const [line, tone] = !u
              ? [TEXT.notUpdated, "text-pending"]
              : u.away
                ? [TEXT.awayToday, "text-todo"]
                : u.blockers
                  ? [TEXT.sentBlocked(u.blockers), "text-danger"]
                  : [TEXT.sentCount(count), "text-done"];
            return (
              <details key={p.user_id} className={`${rowClass} group`}>
                <summary className="flex cursor-pointer list-none items-center gap-3">
                  <Avatar name={p.name} color={colors[p.user_id]} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{p.name}{p.user_id === me ? TEXT.you : ""}</span>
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
      <Link href={`/daily?team=${teamId}`} className={`${buttonClass} w-full`}>{ACTION.myDaily}</Link>
    </>
  );
}

// ---------------------------------------------------------------------------
// แจ้งเตือน
// ---------------------------------------------------------------------------
const when = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(iso));

export function NotificationsView() {
  const list = useNotifications();
  if (!list.length) {
    return (
      <p className="text-sm text-ink-2">
        {TEXT.noNotifications}<Link href="/settings" className="font-semibold text-brand underline">{NAV.settings}</Link>
      </p>
    );
  }
  const readAll = (n: Notification) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() });
  return (
    <>
      {list.some((n) => !n.read_at) ? (
        <ActionButton
          action={markAllRead}
          values={{}}
          variant="secondary"
          className="self-start"
          optimistic={(qc) => qc.setQueryData<Notification[]>(qk.notifications, (d) => d?.map(readAll))}
        >
          {ACTION.markAllRead}
        </ActionButton>
      ) : null}
      <ul className={groupClass}>
        {list.map((n) => (
          <li key={n.id}>
            <Link
              href={`/notifications/${n.id}`}
              prefetch={false}
              className={`flex gap-3 px-4 py-3 hover:bg-brand-soft ${n.read_at ? "bg-surface text-ink-2" : "bg-pending-soft"}`}
            >
              <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${n.read_at ? "" : "bg-brand"}`} />
              <span className="min-w-0 flex-1">
                <span className={`block break-words text-[15px] ${n.read_at ? "" : "font-semibold text-ink"}`}>
                  {n.body}
                  {n.count > 1 ? <span className="text-[13px] font-normal text-ink-2">{TEXT.more(n.count - 1)}</span> : null}
                </span>
                <span className="text-[12px] text-ink-2">{when(n.created_at)}{n.read_at ? "" : TEXT.unread}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
