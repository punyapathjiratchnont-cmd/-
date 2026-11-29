"use client";

import { Avatar } from "@/components/avatar";
import { useCalendar, useTodos } from "@/hooks/use-work";
import { STATS } from "@/lib/th";
import { cn } from "@/lib/utils";
import { todayKey } from "@/lib/work";

function Tile({ label, value, hint, alert }: { label: string; value: number; hint?: string; alert?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4", alert && value > 0 && "border-danger")}>
      <span className="text-[13px] font-semibold text-ink-2">{label}</span>
      <span className={cn("text-3xl font-bold", alert && value > 0 && "text-danger")}>{value}</span>
      {hint ? <span className="text-xs text-ink-3">{hint}</span> : null}
    </div>
  );
}

/** แถบความคืบหน้า: ส่วนที่เสร็จทึบ ส่วนที่เหลืออ่อน */
function Bar({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-subtle" role="img" aria-label={STATS.progress(done, total)}>
        <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-20 shrink-0 text-right text-xs font-semibold text-ink-2">
        {done}/{total} · {pct}%
      </span>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function TeamStats() {
  const { ready, me, members, todos } = useTodos();
  const calendar = useCalendar();
  const today = todayKey();
  const month = today.slice(0, 7);

  if (!ready) {
    return <p role="alert" className="rounded-2xl bg-pending-soft p-4 text-sm font-semibold text-pending">{STATS.notReady}</p>;
  }

  const open = todos.filter((t) => !t.done_at);
  const late = open.filter((t) => {
    const due = t.deadline ?? t.due_date;
    return due !== null && due < today;
  });
  const mineOpen = open.filter((t) => t.assignees.includes(me)).length;
  const mineDone = todos.filter((t) => t.done_at && t.assignees.includes(me)).length;
  const centralWaiting = open.filter((t) => t.central && t.assignees.length === 0).length;

  const people = members
    .map((m) => ({
      member: m,
      open: open.filter((t) => t.assignees.includes(m.id)).length,
      done: todos.filter((t) => t.done_at && t.assignees.includes(m.id)).length,
    }))
    .sort((a, b) => b.done - a.done || b.open - a.open);

  const tags = [...new Set(todos.map((t) => t.tag ?? STATS.noTag))].map((tag) => {
    const list = todos.filter((t) => (t.tag ?? STATS.noTag) === tag);
    return { tag, done: list.filter((t) => t.done_at).length, total: list.length };
  });

  const points = calendar.points.filter((p) => p.due_date.startsWith(month));
  const plans = (calendar.topics ?? []).filter((t) => t.month === `${month}-01`);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={STATS.mineOpen} value={mineOpen} />
        <Tile label={STATS.mineDone} value={mineDone} />
        <Tile label={STATS.central} value={centralWaiting} hint={STATS.centralHint} />
        <Tile label={STATS.late} value={late.length} hint={STATS.lateHint} alert />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title={STATS.people}>
          {people.length ? (
            <ul className="flex flex-col gap-3">
              {people.map(({ member, open: o, done: d }) => (
                <li key={member.id} className="flex items-center gap-3">
                  <Avatar member={member} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {member.name}
                      {member.id === me ? <span className="text-ink-3"> ({STATS.you})</span> : null}
                    </p>
                    <Bar done={d} total={d + o} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">{STATS.empty}</p>
          )}
        </Card>

        <div className="flex flex-col gap-5">
          <Card title={STATS.monthTitle}>
            <p className="text-sm text-ink-2">{STATS.points}</p>
            <Bar done={points.filter((p) => p.done_at).length} total={points.length} />
            <p className="text-sm text-ink-2">{STATS.plans(plans.length)}</p>
          </Card>

          <Card title={STATS.projects}>
            {tags.length ? (
              <ul className="flex flex-col gap-3">
                {tags.map(({ tag, done, total }) => (
                  <li key={tag} className="flex flex-col gap-1">
                    <span className="text-sm font-semibold">{tag}</span>
                    <Bar done={done} total={total} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-2">{STATS.empty}</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
