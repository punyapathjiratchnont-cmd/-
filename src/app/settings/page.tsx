import { DuckLoading } from "@/components/duck-loading";
import Link from "next/link";
import { Suspense } from "react";
import { AppSettings } from "@/components/app-settings";
import { Paper } from "@/components/paper";
import { Prefetch } from "@/components/prefetch";
import { PrefsView } from "@/components/work/prefs-view";
import { PAGE, TEXT } from "@/lib/th";

export const metadata = { title: `${PAGE.settings.title} | Calender` };

export default function SettingsPage() {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <Link href="/my" className="self-start text-sm font-semibold text-ink-2 hover:text-brand">
          ← กลับหน้าหลัก
        </Link>
        <h1 className="text-[30px] font-bold leading-[44px]">{PAGE.settings.title}</h1>
        <p className="flex flex-wrap gap-x-4 text-sm">
          <Link href="/welcome?next=/settings" className="font-semibold text-brand underline">{TEXT.editProfile}</Link>
          <Link href="/teams" className="font-semibold text-brand underline">{TEXT.manageTeam}</Link>
        </p>
        <AppSettings />
        <Suspense fallback={<DuckLoading />}>
          <Prefetch next="/settings" needs={[{ kind: "prefs" }]}>
            <PrefsView />
          </Prefetch>
        </Suspense>
      </div>
    </Paper>
  );
}
