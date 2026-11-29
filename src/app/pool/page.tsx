import { Prefetch } from "@/components/prefetch";
import { Suspense } from "react";
import { ProfileGate } from "@/components/profile-gate";
import { PoolView } from "@/components/work/pool-view";
import { TaskTabs } from "@/components/work/task-tabs";
import { WorkShell } from "@/components/work/work-shell";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.pool.title} | Calender` };

export default function Page() {
  return (
    <WorkShell title={PAGE.pool.title} subtitle={<TaskTabs />}>
      <Suspense fallback={null}>
        <ProfileGate next="/pool" />
      </Suspense>
      <Prefetch next="/pool" needs={[{ kind: "work" }]}>
        <PoolView />
      </Prefetch>
    </WorkShell>
  );
}
