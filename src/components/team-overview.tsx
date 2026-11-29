"use client";

import { CalendarDays, Check, ChevronDown, Flag, Inbox, Sun } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { offerHelp, resolveHelp } from "@/app/work/actions";
import { Avatar } from "@/components/avatar";
import { ActionButton } from "@/components/zform";
import { useTeamDay, useTodos } from "@/hooks/use-work";
import { formatDay } from "@/lib/date";
import { qk } from "@/lib/queries";
import { ACTION, SECTION, TEXT } from "@/lib/th";
import { PRIORITY_COLORS, type Todo } from "@/lib/todo";
import { cn } from "@/lib/utils";
import { todayKey } from "@/lib/work";

type StatusFilter = "active" | "done" | "all" | "central";

function TaskLine({ todo, today }: { todo: Todo; today: string }) {
  const [open, setOpen] = useState(false);
  const doneSub = todo.items.filter((i) => i.done_at).length;
  const totalSub = todo.items.length;
  const due = todo.deadline ?? todo.due_date;
  const late = !todo.done_at && Boolean(due && due < today);
  const expandable = totalSub > 0 || Boolean(todo.details.trim());

  return (
    <li className="py-2.5 first:pt-1 last:pb-1">
      <div className="flex items-center gap-3">
        {todo.done_at ? (
          <span
            aria-label="เสร็จแล้ว"
            className="flex size-5 shrink-0 items-center justify-center rounded-full bg-done-soft text-done"
          >
            <Check className="size-3 stroke-[3]" aria-hidden="true" />
          </span>
        ) : (
          <span
            aria-label={late ? "เลยกำหนด" : "กำลังทำ"}
            className={cn(
              "ml-1.5 mr-1 size-2.5 shrink-0 rounded-full",
              late ? "bg-danger" : "bg-brand/45",
            )}
          />
        )}

        {expandable ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
          >
            <span className={cn("truncate text-[14.5px] font-medium text-ink", todo.done_at && "text-ink-3 line-through")}>
              {todo.title}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={cn("size-4 shrink-0 text-ink-3 transition-transform", open && "rotate-180")}
            />
          </button>
        ) : (
          <span className={cn("min-w-0 flex-1 truncate text-[14.5px] font-medium text-ink", todo.done_at && "text-ink-3 line-through")}>
            {todo.title}
          </span>
        )}

        <div className="flex shrink-0 items-center gap-2 text-xs text-ink-2">
          {todo.tag ? (
            <span className="hidden rounded-md bg-subtle px-2 py-0.5 font-medium text-ink-2 sm:inline">
              #{todo.tag}
            </span>
          ) : null}
          {totalSub > 0 ? (
            <span className="rounded-md bg-brand-soft/70 px-2 py-0.5 font-semibold text-brand">
              {doneSub}/{totalSub}
            </span>
          ) : null}
          {due ? (
            <span className={cn("inline-flex items-center gap-1 font-medium", late && "font-bold text-danger")}>
              <CalendarDays className="size-3.5" aria-hidden="true" />
              {formatDay(due)}
            </span>
          ) : null}
          {todo.priority < 4 ? (
            <Flag
              aria-hidden="true"
              className="size-3.5 shrink-0"
              style={{ color: PRIORITY_COLORS[todo.priority] }}
            />
          ) : null}
        </div>
      </div>

      {expandable ? (
        <div
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-250 ease-out",
            open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
        >
          <div className="overflow-hidden">
            <div className="mt-2 ml-8 flex flex-col gap-1.5 border-l-2 border-line pl-3 text-xs text-ink-2">
              {todo.details.trim() ? <p className="whitespace-pre-wrap">{todo.details}</p> : null}
              {totalSub > 0 ? (
                <ul className="flex flex-col gap-1">
                  {todo.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-2">
                      <span className={cn("size-1.5 rounded-full transition-colors", item.done_at ? "bg-done" : "bg-ink-3")} />
                      <span className={cn(item.done_at && "text-ink-3 line-through")}>{item.title}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </li>
  );
}

export function TeamOverview({ teamId }: { teamId: string }) {
  const { ready, me, members, todos } = useTodos();
  const { updates, helps } = useTeamDay(teamId);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [memberFilter, setMemberFilter] = useState<string>("all");
  const today = todayKey();

  if (!ready) {
    return (
      <p role="alert" className="rounded-2xl bg-pending-soft p-4 text-sm font-semibold text-pending">
        ยังไม่ได้ติดตั้งตาราง To-do ในฐานข้อมูล
      </p>
    );
  }

  const updateByUser = new Map(updates.map((u) => [u.user_id, u]));
  const nameOf = new Map(members.map((m) => [m.id, m.name]));

  const activeTodos = todos.filter((t) => !t.done_at);
  const doneTodos = todos.filter((t) => Boolean(t.done_at));
  const centralOpen = activeTodos.filter((t) => t.central || t.assignees.length === 0);

  const awayCount = members.filter((m) => updateByUser.get(m.id)?.away).length;
  const sentCount = members.filter((m) => {
    const u = updateByUser.get(m.id);
    return Boolean(u && !u.away);
  }).length;
  const myDailySent = updateByUser.has(me);

  const shownMembers = memberFilter === "all" ? members : members.filter((m) => m.id === memberFilter);

  const tabs: { id: StatusFilter; label: string; count: number }[] = [
    { id: "active", label: "กำลังทำ", count: activeTodos.length },
    { id: "done", label: "เสร็จแล้ว", count: doneTodos.length },
    { id: "all", label: "ทั้งหมด", count: todos.length },
    { id: "central", label: "งานกลาง", count: centralOpen.length },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* แถบควบคุมหลัก: สลับดูตามสถานะ + สถานะอัปเดตวันนี้ */}
      <div className="ui-fade-up flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="กรองตามสถานะงาน">
          {tabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all duration-200 active:scale-[0.97]",
                  active ? "bg-brand text-white shadow-xs" : "text-ink-2 hover:bg-subtle",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none",
                    active ? "bg-white/20 text-white" : "bg-subtle text-ink-2",
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5 sm:border-t-0 sm:pt-0">
          <Link
            href="/daily"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
              myDailySent ? "bg-done-soft text-done" : "bg-pending-soft text-pending hover:opacity-85",
            )}
          >
            <Sun className="size-3.5" aria-hidden="true" />
            อัปเดตวันนี้ {sentCount}/{Math.max(0, members.length - awayCount)}
            {!myDailySent ? " · ส่งเลย →" : ""}
          </Link>
          <Link
            href="/todo"
            className="inline-flex items-center rounded-xl border border-line px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-brand hover:text-brand"
          >
            เปิด To-do list →
          </Link>
        </div>
      </div>

      {/* บอร์ดต้องการคนช่วย (แสดงเฉพาะเมื่อมีคนขอความช่วยเหลือ) */}
      {helps.length > 0 ? (
        <section className="flex flex-col gap-2 rounded-2xl border-2 border-danger/50 bg-danger-soft/35 p-4">
          <h2 className="text-sm font-bold text-danger">
            {SECTION.needsHelp} ({helps.length})
          </h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {helps.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-surface px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-ink">{r.note}</p>
                  <p className="text-xs text-ink-2">{nameOf.get(r.requested_by ?? "") ?? TEXT.member}</p>
                </div>
                {r.requested_by === me ? (
                  <ActionButton action={resolveHelp} values={{ id: r.id }} size="sm" variant="secondary">
                    {ACTION.helpResolved}
                  </ActionButton>
                ) : (
                  <ActionButton
                    action={offerHelp}
                    values={{ id: r.id }}
                    size="sm"
                    optimistic={(qc) =>
                      qc.setQueryData(qk.teamDay(teamId), { updates, helps: helps.filter((h) => h.id !== r.id) })
                    }
                  >
                    {ACTION.helpOffer}
                  </ActionButton>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* มุมมอง "งานกลาง" */}
      {statusFilter === "central" ? (
        <section key="central-view" className="ui-fade-up rounded-2xl border border-line bg-surface p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <Inbox className="size-4 text-pending" aria-hidden="true" />
              งานกองกลางที่ยังไม่มีผู้รับ ({centralOpen.length})
            </h2>
            <Link href="/todo" className="text-xs font-bold text-brand underline">
              ไปหยิบงาน →
            </Link>
          </div>
          {centralOpen.length > 0 ? (
            <ul className="divide-y divide-line/60">
              {centralOpen.map((t) => (
                <TaskLine key={t.id} todo={t} today={today} />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-ink-3">ไม่มีงานค้างในกองกลางแล้ว เยี่ยมมาก!</p>
          )}
        </section>
      ) : (
        <>
          {/* กรองเลือกดูเฉพาะบางคน */}
          {members.length > 1 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMemberFilter("all")}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  memberFilter === "all"
                    ? "bg-ink text-surface"
                    : "bg-surface text-ink-2 ring-1 ring-line hover:bg-subtle",
                )}
              >
                ทุกคน ({members.length})
              </button>
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMemberFilter(m.id)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-full py-1 pl-1.5 pr-3 text-xs font-semibold transition-colors",
                    memberFilter === m.id
                      ? "bg-ink text-surface"
                      : "bg-surface text-ink-2 ring-1 ring-line hover:bg-subtle",
                  )}
                >
                  <Avatar member={m} className="size-5 text-[10px]" />
                  <span>{m.name}</span>
                </button>
              ))}
            </div>
          ) : null}

          {/* รายชื่อสมาชิกแต่ละคนแบบสแกนง่าย */}
          <div key={`${statusFilter}-${memberFilter}`} className="flex flex-col gap-3">
            {shownMembers.map((m, idx) => {
              const myAll = todos.filter((t) => t.assignees.includes(m.id));
              const myActive = myAll.filter((t) => !t.done_at);
              const myDone = myAll.filter((t) => Boolean(t.done_at));
              const visibleTasks =
                statusFilter === "active" ? myActive : statusFilter === "done" ? myDone : myAll;
              const pct = myAll.length > 0 ? Math.round((myDone.length / myAll.length) * 100) : 0;
              const daily = updateByUser.get(m.id);

              return (
                <section
                  key={m.id}
                  style={{ animationDelay: `${idx * 55}ms` }}
                  className="ui-fade-up group overflow-hidden rounded-2xl border border-line bg-surface transition-all duration-200 hover:border-brand/30 hover:shadow-sm"
                >
                  {/* หัวแถวสมาชิก */}
                  <div className="flex flex-wrap items-center gap-3 border-b border-line/70 px-4 py-3.5 sm:px-5">
                    <Avatar member={m} className="size-10 text-sm transition-transform duration-200 group-hover:scale-105" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-[15px] font-bold text-ink">{m.name}</h3>
                        {m.id === me ? (
                          <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10.5px] font-bold text-brand">
                            คุณ
                          </span>
                        ) : null}
                        {daily?.away ? (
                          <span className="rounded-full bg-todo-soft px-2 py-0.5 text-[10.5px] font-semibold text-todo">
                            วันนี้ไม่อยู่
                          </span>
                        ) : daily ? (
                          <span className="rounded-full bg-done-soft px-2 py-0.5 text-[10.5px] font-semibold text-done">
                            ส่งอัปเดตแล้ว
                          </span>
                        ) : (
                          <span className="rounded-full bg-subtle px-2 py-0.5 text-[10.5px] font-semibold text-ink-2">
                            ยังไม่ได้อัปเดตวันนี้
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-2">
                        กำลังทำ <strong className="text-ink">{myActive.length}</strong> · เสร็จแล้ว{" "}
                        <strong className="text-done">{myDone.length}</strong>
                      </p>
                    </div>

                    {/* แถบความคืบหน้ากะทัดรัด */}
                    {myAll.length > 0 ? (
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-subtle sm:w-32">
                          <div
                            className="ui-bar-fill h-full rounded-full bg-done transition-[width] duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-9 text-right text-xs font-bold text-ink-2">{pct}%</span>
                      </div>
                    ) : null}
                  </div>

                  {/* รายการงานแบบแถวสะอาดตา (กดขยายดูงานย่อยได้) */}
                  <div className="px-4 py-2 sm:px-5">
                    {visibleTasks.length > 0 ? (
                      <ul className="divide-y divide-line/60">
                        {visibleTasks.map((t) => (
                          <TaskLine key={t.id} todo={t} today={today} />
                        ))}
                      </ul>
                    ) : (
                      <p className="py-3 text-xs text-ink-3">
                        {statusFilter === "done" ? "ยังไม่มีงานที่ทำเสร็จ" : "ไม่มีงานค้างอยู่ตอนนี้"}
                      </p>
                    )}

                    {/* อัปเดตประจำวันวันนี้ (ถ้ามี) */}
                    {daily && !daily.away && (daily.yesterday || daily.today || daily.blockers) ? (
                      <div className="my-2 flex flex-wrap gap-x-5 gap-y-1 rounded-xl bg-app/70 px-3.5 py-2.5 text-xs text-ink-2">
                        {daily.yesterday ? (
                          <span>
                            <strong className="text-ink">เมื่อวาน:</strong> {daily.yesterday}
                          </span>
                        ) : null}
                        {daily.today ? (
                          <span>
                            <strong className="text-ink">วันนี้:</strong> {daily.today}
                          </span>
                        ) : null}
                        {daily.blockers ? (
                          <span className="font-semibold text-danger">
                            <strong>ติดขัด:</strong> {daily.blockers}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
