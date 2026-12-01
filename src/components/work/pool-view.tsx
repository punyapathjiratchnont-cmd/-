"use client";

import Link from "next/link";
import { assignTask } from "@/app/work/actions";
import { inputClass } from "@/components/ui-classes";
import { patchTask, useAction } from "@/hooks/use-action";
import { useWork } from "@/hooks/use-work";
import { POOL } from "@/lib/th";
import type { Member, TeamTask } from "@/lib/work";
import { cn } from "@/lib/utils";

const DAY = 24 * 60 * 60 * 1000;
/** จำนวนวันที่ค้างอยู่ในกองกลาง (ยังไม่ได้รัน SQL = ไม่รู้ = 0) */
export const poolDays = (t: Pick<TeamTask, "pool_since">) => (t.pool_since ? Math.floor((Date.now() - Date.parse(t.pool_since)) / DAY) : 0);

/** มอบงานในกองกลางให้คนในทีม → รอเขาตอบรับ */
export function AssignSelect({ task, team, me }: { task: TeamTask; team: Member[]; me: string }) {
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

/** แถบเตือนในภาพรวมทีม: งานค้างในกองกลางเกิน 7 วัน */
export function StalePoolBanner() {
  const { tasks } = useWork();
  const stale = tasks.filter((t) => t.status === "pool" && poolDays(t) >= 7);
  if (!stale.length) return null;
  return (
    <Link href="/todo" role="status" className="flex min-h-11 flex-wrap items-center gap-2 rounded-2xl border-2 border-attention bg-pending-soft px-4 py-3 text-[15px] font-semibold text-pending hover:underline">
      {POOL.staleBanner(stale.length)}
    </Link>
  );
}
