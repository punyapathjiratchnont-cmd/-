import { Suspense } from "react";
import { Paper } from "@/components/paper";
import { Prefetch } from "@/components/prefetch";
import { NotificationsView } from "@/components/work/views";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.notifications.title} | Calender` };

export default function NotificationsPage() {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <h1 className="text-[30px] font-bold leading-[44px]">{PAGE.notifications.title}</h1>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-subtle" />}>
          <Prefetch next="/notifications" needs={[{ kind: "notifications" }]}>
            <NotificationsView />
          </Prefetch>
        </Suspense>
      </div>
    </Paper>
  );
}
