import Link from "next/link";
import { Suspense } from "react";
import { Paper } from "@/components/paper";
import { SettingsPanel } from "@/components/settings-panel";
import { getUserKey } from "@/lib/auth";

export const metadata = { title: "ตั้งค่า | Calender" };

export default function SettingsPage() {
  return (
    <Paper>
      <Suspense fallback={<div className="mx-auto h-96 w-full max-w-2xl animate-pulse rounded-2xl bg-indigo/10" />}>
        <SettingsLoader />
      </Suspense>
      {/* งานใน to-do ส่วนตัวเดิมยังอยู่ในเบราว์เซอร์ */}
      <p className="mx-auto mt-8 w-full max-w-2xl text-[13px] text-ink-2">
        <Link href="/welcome?next=/settings" className="font-semibold text-brand underline">แก้ชื่อและสีของฉัน</Link>
        <br />
        ข้อมูลเดิมในเครื่องนี้: <Link href="/tasks" className="font-semibold text-brand underline">to-do ส่วนตัว</Link>
        {" · "}
        <Link href="/calendar" className="font-semibold text-brand underline">ปฏิทิน</Link>
      </p>
    </Paper>
  );
}

async function SettingsLoader() {
  await getUserKey();
  return <SettingsPanel />;
}
