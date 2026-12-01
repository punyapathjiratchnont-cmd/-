import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Paper } from "@/components/paper";
import { DuckLoading } from "@/components/duck-loading";

/** หัวหน้าเพจตาม Figma: บรรทัดเล็กสีรอง + หัวเรื่องใหญ่ */
export function WorkShell({ title, subtitle, tabs, wide, children }: { title: string; subtitle?: ReactNode; tabs?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <Paper>
      {/* ห้ามใส่อนิเมชันที่กล่องนี้: transform จะทำให้ปุ่มโปรไฟล์ (fixed) ข้างในเลื่อนตามหน้า */}
      <div className={`mx-auto flex w-full flex-col gap-[18px] ${wide ? "" : "max-w-2xl"}`}>
        <header className="ui-fade-up min-h-12 pr-28">
          {subtitle ? <div className="text-[13px] text-ink-2">{subtitle}</div> : null}
          <h1 className="text-[30px] font-bold leading-[44px]">{title}</h1>
        </header>
        {tabs}
        <Suspense fallback={<DuckLoading />}>{children}</Suspense>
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

