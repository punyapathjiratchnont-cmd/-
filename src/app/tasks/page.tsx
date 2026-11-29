import { Suspense } from "react";
import { Prefetch } from "@/components/prefetch";
import { ProfileGate } from "@/components/profile-gate";
import { MyView } from "@/components/work/views";
import { TaskTabs } from "@/components/work/task-tabs";
import { WorkShell } from "@/components/work/work-shell";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.my.title} | Calender` };

/** งานของฉัน (M1/D2): พิมพ์ชื่อแล้ว Enter = งานใหม่ ผู้รับฉัน กำหนดส่งวันนี้ ความสำคัญปกติ */
export default function Page() {
  return (
    <WorkShell title={PAGE.my.title} subtitle={<TaskTabs />}>
      <Suspense fallback={null}>
        <ProfileGate next="/tasks" />
      </Suspense>
      <Prefetch next="/tasks" needs={[{ kind: "work" }]}>
        <MyView />
      </Prefetch>
    </WorkShell>
  );
}
