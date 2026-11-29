"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { markAllRead, offerHelp, resolveHelp, submitDaily } from "@/app/work/actions";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { buttonClass } from "@/components/ui-classes";
import { ActionButton, ZForm } from "@/components/zform";
import { Board } from "@/components/work/board";
import { NewTaskForm } from "@/components/work/new-task-form";
import { PostponeAnswer, RespondButtons } from "@/components/work/respond-actions";
import { ShowMore } from "@/components/work/show-more";
import { TaskRow } from "@/components/work/task-row";
import { NeedProject } from "@/components/work/need-project";
import { useDaily, useNotifications, useTeamDay, useWork } from "@/hooks/use-work";
import { qk, type Notification } from "@/lib/queries";
import { ACTION, FIELD, NAV, SECTION, STATUS, TEXT } from "@/lib/th";
import { dailyPrefill } from "@/lib/daily-prefill";
import { compareWork, formatDay, todayKey, type TeamTask } from "@/lib/work";

const chip = (active: boolean) =>
  `rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${active ? "bg-brand text-on-brand" : "bg-surface text-ink-2 hover:bg-subtle"}`;

// ---------------------------------------------------------------------------
// งานของฉัน (M1)
// ---------------------------------------------------------------------------
export function MyView() {
  const { me, projects, members, tasks, names, colors, progress, participants } = useWork();
  if (!projects.length) return <NeedProject />;
  const today = todayKey();
  const mine = tasks.filter((t) => t.owner_id === me).sort(compareWork);
  const waiting = mine.filter((t) => t.status === "pending");
  const postpones = tasks.filter((t) => t.status === "pending" && t.assigned_by === me && t.proposed_due_date);
  const open = mine.filter((t) => t.status !== "pending" && t.status !== "done");
  const toReview = tasks.filter((t) => t.status === "review" && t.reviewer_id === me);
  const joined = tasks.filter((t) => t.status !== "done" && t.owner_id !== me && participants.some((p) => p.task_id === t.id && p.user_id === me));
  const groups: [string, TeamTask[]][] = [
    [SECTION.late, open.filter((t) => t.due_date && t.due_date < today)],
    [SECTION.today, open.filter((t) => t.due_date === today)],
    [SECTION.later, open.filter((t) => t.due_date && t.due_date > today)],
    [SECTION.noDue, open.filter((t) => !t.due_date)],
    [SECTION.done, mine.filter((t) => t.status === "done")],
  ];
  const projectName = (id: string) => projects.find((p) => p.id === id)?.name;
  const row = (task: TeamTask) => (
    <TaskRow key={task.id} task={task} today={today} names={names} colors={colors} progress={progress[task.id]} project={projectName(task.project_id)} me={me} />
  );

  return (
    <>
      {waiting.length ? (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <h2 className={sectionTitleClass}>{SECTION.waiting(waiting.length)}</h2>
          {waiting.map((task) => (
            <div key={task.id} className="flex flex-col gap-2 rounded-[12px] bg-surface p-3.5">
              <Link href={`/task/${task.id}`} className="text-[15px] font-semibold hover:text-brand">{task.title}</Link>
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
        <section className="flex flex-col gap-2 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <h2 className={sectionTitleClass}>{SECTION.toReview(toReview.length)}</h2>
          <div className={groupClass}>{toReview.map(row)}</div>
        </section>
      ) : null}

      <NewTaskForm projects={projects} members={members} me={me} defaultOwner="me" />

      {postpones.length ? (
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>{SECTION.postpones}</h2>
          <div className={groupClass}>
            {postpones.map((task) => (
              <div key={task.id} className={`${rowClass} flex flex-col gap-2`}>
                <p className="text-[15px] font-semibold">{task.title}</p>
                <p className="text-[13px] text-ink-2">{TEXT.askedPostpone(names[task.owner_id!] ?? TEXT.member, formatDay(task.proposed_due_date!))}</p>
                <PostponeAnswer id={task.id} />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {joined.length ? (
        <section className="flex flex-col gap-2">
          <h2 className={`${sectionTitleClass} flex justify-between`}>
            {SECTION.joined}
            <span className="text-[13px] font-normal text-ink-2">{SECTION.count(joined.length)}</span>
          </h2>
          <div className={groupClass}>{joined.map(row)}</div>
        </section>
      ) : null}

      {groups.map(([label, list]) =>
        list.length ? (
          <section key={label} className="flex flex-col gap-2">
            <h2 className={`${sectionTitleClass} flex justify-between`}>
              {label}
              <span className="text-[13px] font-normal text-ink-2">{SECTION.count(list.length)}</span>
            </h2>
            <ShowMore items={list.map(row)} />
          </section>
        ) : null,
      )}

      {!waiting.length && !toReview.length && !open.some((t) => t.due_date && t.due_date <= today) ? (
        <p className="text-sm text-ink-2">
          {TEXT.emptyToday}<Link href="/pool" className="font-semibold text-brand underline">{NAV.pool}</Link>
        </p>
      ) : null}
    </>
  );
}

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
  const waiting = tasks.filter((t) => t.owner_id === me && t.status === "pending").sort(compareWork);
  const toReview = tasks.filter((t) => t.status === "review" && t.reviewer_id === me).sort(compareWork);
  const postpones = tasks.filter((t) => t.status === "pending" && t.assigned_by === me && t.proposed_due_date);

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
      {waiting.length ? (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <h2 className={sectionTitleClass}>{SECTION.waiting(waiting.length)}</h2>
          {waiting.map((task) => (
            <div key={task.id} className="flex flex-col gap-2 rounded-[12px] bg-surface p-3.5">
              <Link href={`/task/${task.id}`} className="text-[15px] font-semibold hover:text-brand">{task.title}</Link>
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
        <section className="flex flex-col gap-2 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <h2 className={sectionTitleClass}>{SECTION.toReview(toReview.length)}</h2>
          <div className={groupClass}>
            {toReview.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                today={today}
                names={names}
                colors={colors}
                progress={progress[task.id]}
                project={projects.find((p) => p.id === task.project_id)?.name}
                me={me}
              />
            ))}
          </div>
        </section>
      ) : null}

      {postpones.length ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
          <h2 className={sectionTitleClass}>{SECTION.postpones}</h2>
          <div className={groupClass}>
            {postpones.map((task) => (
              <div key={task.id} className={`${rowClass} flex flex-col gap-2`}>
                <p className="text-[15px] font-semibold">{task.title}</p>
                <p className="text-[13px] text-ink-2">{TEXT.askedPostpone(names[task.owner_id!] ?? TEXT.member, formatDay(task.proposed_due_date!))}</p>
                <PostponeAnswer id={task.id} />
              </div>
            ))}
          </div>
        </section>
      ) : null}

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
        <div className="flex flex-wrap gap-2">
          <Link href={href({ project: "" })} className={chip(!q.project)}>{TEXT.allProjects}</Link>
          {projects.map((p) => <Link key={p.id} href={href({ project: p.id })} className={chip(q.project === p.id)}>{p.name}</Link>)}
        </div>
        <div className="flex flex-wrap gap-2">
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
  const existing = useDaily(teamId);
  const today = todayKey();
  // เติมให้ล่วงหน้าจากงานจริง (แก้ได้ก่อนส่ง) — ทดสอบใน supabase/tests/daily-prefill.test.mjs
  const { yesterday: doneYesterday, today: plannedToday, blockers: blockedNow } = dailyPrefill(tasks, me, today);

  return (
    <>
      <TeamTabs base="/daily" current={teamId} />
      {existing ? <p className="text-[13px] text-done">{TEXT.sentToday}</p> : null}
      <ZForm
        key={teamId + JSON.stringify(existing)}
        schema="daily"
        action={submitDaily}
        hidden={{ teamId }}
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
        <Link href="/pool" className={chip(false)}>{NAV.pool}</Link>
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
