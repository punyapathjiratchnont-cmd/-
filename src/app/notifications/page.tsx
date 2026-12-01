import Link from "next/link";
import { Suspense } from "react";
import { DuckLoading } from "@/components/duck-loading";
import { Paper } from "@/components/paper";
import { Prefetch } from "@/components/prefetch";
import { NotificationsView } from "@/components/work/views";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.notifications.title} | Calender` };

export default function NotificationsPage() {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <Link href="/my" className="self-start text-sm font-semibold text-ink-2 hover:text-brand">
          ← กลับหน้าหลัก
        </Link>
        <h1 className="text-[30px] font-bold leading-[44px]">{PAGE.notifications.title}</h1>
        <Suspense fallback={<DuckLoading />}>
          <Prefetch next="/notifications" needs={[{ kind: "notifications" }]}>
            <NotificationsView />
          </Prefetch>
        </Suspense>
      </div>
    </Paper>
  );
}
