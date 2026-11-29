import { Suspense } from "react";
import { Prefetch } from "@/components/prefetch";
import { ProfileGate } from "@/components/profile-gate";
import { BoardView } from "@/components/work/views";
import { TaskTabs } from "@/components/work/task-tabs";
import { WorkShell } from "@/components/work/work-shell";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.board.title} | Calender` };

/** บอร์ดทีม (M8/D1) */
export default function Page() {
  return (
    <WorkShell title={PAGE.board.title} subtitle={<TaskTabs />} wide>
      <Suspense fallback={null}>
        <ProfileGate next="/tasks/board" />
      </Suspense>
      <Prefetch next="/tasks/board" needs={[{ kind: "work" }]}>
        <BoardView />
      </Prefetch>
    </WorkShell>
  );
}
