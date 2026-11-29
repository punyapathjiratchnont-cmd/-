import { Suspense } from "react";
import { Prefetch } from "@/components/prefetch";
import { ProfileGate } from "@/components/profile-gate";
import { StatsPageSkeleton } from "@/components/skeletons";
import { HomeShortcuts } from "@/components/stats/home-shortcuts";
import { TeamStats } from "@/components/stats/team-stats";
import { TodayLabel } from "@/components/work/work-shell";
import { STATS } from "@/lib/th";

export const metadata = { title: `${STATS.title} | Calender` };

/** หน้าแรกของแอป: สรุปตัวเลขของทีม + ทางลัดไปทุกโหมด */
export default function Page() {
  return (
    <main className="relative min-h-dvh w-full bg-app px-3 py-5 sm:px-6">
      <Suspense fallback={null}>
        <ProfileGate next="/stats" />
      </Suspense>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <header className="min-h-12 pr-32">
          <p className="text-[13px] text-ink-2">
            <TodayLabel />
          </p>
          <h1 className="text-2xl font-bold">{STATS.title}</h1>
        </header>
        <HomeShortcuts />
        <Suspense fallback={<StatsPageSkeleton />}>
          <Prefetch next="/stats" needs={[{ kind: "todos" }, { kind: "calendar" }]}>
            <TeamStats />
          </Prefetch>
        </Suspense>
      </div>
    </main>
  );
}
