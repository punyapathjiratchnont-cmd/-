import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Paper } from "@/components/paper";
import { FormPageSkeleton } from "@/components/skeletons";

/** หัวหน้าเพจตาม Figma: บรรทัดเล็กสีรอง + หัวเรื่องใหญ่ */
export function WorkShell({ title, subtitle, wide, children }: { title: string; subtitle: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <Paper>
      <div className={`ui-fade-up mx-auto flex w-full flex-col gap-[18px] ${wide ? "" : "max-w-2xl"}`}>
        <header className="pr-28">
          <p className="text-[13px] text-ink-2">{subtitle}</p>
          <h1 className="text-[30px] font-bold leading-[44px]">{title}</h1>
        </header>
        <Suspense fallback={<FormPageSkeleton />}>{children}</Suspense>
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

