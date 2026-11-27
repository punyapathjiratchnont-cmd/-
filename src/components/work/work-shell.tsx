import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Paper } from "@/components/paper";

/** หัวหน้าเพจตาม Figma: บรรทัดเล็กสีรอง + หัวเรื่องใหญ่ */
export function WorkShell({ title, subtitle, wide, children }: { title: string; subtitle: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <Paper>
      <div className={`mx-auto flex w-full flex-col gap-[18px] ${wide ? "" : "max-w-2xl"}`}>
        <header>
          <p className="text-[13px] text-ink-2">{subtitle}</p>
          <h1 className="text-[30px] font-bold leading-[44px]">{title}</h1>
        </header>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-subtle" />}>{children}</Suspense>
      </div>
    </Paper>
  );
}

/** วันนี้แบบยาวตามเวลาไทย คำนวณตอนเปิดหน้า (ห้ามคำนวณตอน build) */
async function TodayText() {
  await connection();
  return new Intl.DateTimeFormat("th-TH", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Bangkok" }).format(new Date());
}

export function TodayLabel() {
  return (
    <Suspense fallback={" "}>
      <TodayText />
    </Suspense>
  );
}

/** ยังไม่มีทีมหรือโปรเจกต์ → พาไปสร้างก่อน */
export function NeedProject() {
  return (
    <p className="text-[15px]">
      ยังไม่มีโปรเจกต์ <Link href="/teams" className="font-semibold text-brand underline">ไปสร้างทีมและโปรเจกต์</Link> ก่อนเพิ่มงาน
    </p>
  );
}
