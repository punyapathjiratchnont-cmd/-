import Link from "next/link";
import { Suspense } from "react";
import { savePrefs } from "@/app/work/actions";
import { AppSettings } from "@/components/app-settings";
import { ActionForm } from "@/components/form-ui";
import { buttonClass, inputClass } from "@/components/ui-classes";
import { Paper } from "@/components/paper";
import { SettingsPanel } from "@/components/settings-panel";
import { getOptionalUser, getUserKey } from "@/lib/auth";
import { PREF_LABELS, PREF_TYPES } from "@/lib/notify-types";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "ตั้งค่า | Calender" };

export default function SettingsPage() {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <h1 className="text-[30px] font-bold leading-[44px]">ตั้งค่า</h1>
        <AppSettings />
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-subtle" />}>
          <Prefs />
        </Suspense>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-subtle" />}>
          <SettingsLoader />
        </Suspense>
        {/* งานใน to-do ส่วนตัวเดิมยังอยู่ในเบราว์เซอร์ */}
        <p className="text-[13px] text-ink-2">
          <Link href="/welcome?next=/settings" className="font-semibold text-brand underline">แก้ชื่อและสีของฉัน</Link>
          <br />
          ข้อมูลเดิมในเครื่องนี้: <Link href="/tasks" className="font-semibold text-brand underline">to-do ส่วนตัว</Link>
          {" · "}
          <Link href="/calendar" className="font-semibold text-brand underline">ปฏิทิน</Link>
        </p>
      </div>
    </Paper>
  );
}

async function Prefs() {
  const user = await getOptionalUser();
  if (!user) return null;
  const supabase = await createClient();
  const [prefs, profile] = await Promise.all([
    supabase.from("notification_prefs").select("type, enabled").eq("user_id", user.id),
    supabase.from("profiles").select("quiet_start, quiet_end").eq("id", user.id).single(),
  ]);
  const off = new Set((prefs.data ?? []).filter((p) => !p.enabled).map((p) => p.type));

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
      <h2 className="text-base font-bold">เลือกเรื่องที่จะเด้งแจ้งเตือน</h2>
      <p className="text-[13px] text-ink-2">ทุกเรื่องยังอยู่ในกระดิ่งเสมอ “ถูกมอบงาน” และ “ขอเลื่อน” ปิดไม่ได้</p>
      <ActionForm action={savePrefs} className="flex flex-col gap-2">
        {PREF_TYPES.map((type) => (
          <label key={type} className="flex min-h-11 items-center justify-between gap-3 text-sm">
            {PREF_LABELS[type]}
            <input type="checkbox" name={`pref_${type}`} defaultChecked={!off.has(type)} className="size-5 accent-brand" />
          </label>
        ))}
        <p className="mt-2 text-sm font-semibold">ช่วงเวลาห้ามรบกวน</p>
        <div className="flex items-center gap-2 text-sm">
          <input type="time" name="quietStart" aria-label="เริ่ม" defaultValue={profile.data?.quiet_start?.slice(0, 5) ?? ""} className={inputClass} />
          ถึง
          <input type="time" name="quietEnd" aria-label="สิ้นสุด" defaultValue={profile.data?.quiet_end?.slice(0, 5) ?? ""} className={inputClass} />
        </div>
        <button type="submit" className={buttonClass}>บันทึก</button>
      </ActionForm>
    </section>
  );
}

async function SettingsLoader() {
  await getUserKey();
  return <SettingsPanel />;
}
