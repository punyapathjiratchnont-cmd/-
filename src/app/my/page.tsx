import { Suspense } from "react";
import { TeamCalendar } from "@/components/calendar/team-calendar";
import { Prefetch } from "@/components/prefetch";
import { ProfileGate } from "@/components/profile-gate";
import { CalendarPageSkeleton } from "@/components/skeletons";
import { CAL, PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.my.title} | Calender` };

export default function Page() {
  return (
    <main className="relative min-h-dvh w-full bg-app px-3 py-5 sm:px-6">
      <Suspense fallback={null}>
        <ProfileGate next="/my" />
      </Suspense>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        {/* เว้นขวาไว้ให้ปุ่มโปรไฟล์ */}
        <header className="min-h-12 pr-16">
          <h1 className="text-2xl font-bold">{CAL.title}</h1>
          <p className="text-sm text-ink-2">{CAL.subtitle}</p>
        </header>
        <Suspense fallback={<CalendarPageSkeleton />}>
          <Prefetch next="/my" needs={[{ kind: "calendar" }]}>
            <TeamCalendar />
          </Prefetch>
        </Suspense>
      </div>
    </main>
  );
}
