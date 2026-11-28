import Link from "next/link";
import { Suspense } from "react";
import { AppSettings } from "@/components/app-settings";
import { Paper } from "@/components/paper";
import { Prefetch } from "@/components/prefetch";
import { SettingsPanel } from "@/components/settings-panel";
import { PrefsView } from "@/components/work/prefs-view";
import { getUserKey } from "@/lib/auth";
import { PAGE, TEXT } from "@/lib/th";

export const metadata = { title: `${PAGE.settings.title} | Calender` };

export default function SettingsPage() {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <h1 className="text-[30px] font-bold leading-[44px]">{PAGE.settings.title}</h1>
        <AppSettings />
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-subtle" />}>
          <Prefetch next="/settings" needs={[{ kind: "prefs" }]}>
            <PrefsView />
          </Prefetch>
        </Suspense>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-subtle" />}>
          <SettingsLoader />
        </Suspense>
        {/* งานใน to-do ส่วนตัวเดิมยังอยู่ในเบราว์เซอร์ */}
        <p className="text-[13px] text-ink-2">
          <Link href="/welcome?next=/settings" className="font-semibold text-brand underline">{TEXT.editProfile}</Link>
          <br />
          {TEXT.legacyData}
          <Link href="/tasks" className="font-semibold text-brand underline">{TEXT.legacyTodo}</Link>
          {" · "}
          <Link href="/calendar" className="font-semibold text-brand underline">{TEXT.legacyCalendar}</Link>
        </p>
      </div>
    </Paper>
  );
}

async function SettingsLoader() {
  await getUserKey();
  return <SettingsPanel />;
}
