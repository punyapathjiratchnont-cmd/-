import { Prefetch } from "@/components/prefetch";
import { SearchView } from "@/components/work/search-view";
import { Suspense } from "react";
import { ProfileGate } from "@/components/profile-gate";
import { TaskTabs } from "@/components/work/task-tabs";
import { WorkShell } from "@/components/work/work-shell";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.search.title} | Calender` };

export default function Page() {
  return (
    <WorkShell title={PAGE.search.title} subtitle={<TaskTabs />} wide>
      <Suspense fallback={null}>
        <ProfileGate next="/search" />
      </Suspense>
      <Prefetch next="/search" needs={[{ kind: "work" }]}>
        <SearchView />
      </Prefetch>
    </WorkShell>
  );
}
