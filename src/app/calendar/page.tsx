import { Suspense } from "react";
import { Calendar, CalendarSkeleton } from "@/components/calendar";
import { Paper } from "@/components/paper";
import { getUserKey } from "@/lib/auth";

export const metadata = { title: "ปฏิทิน | Calender" };

export default function CalendarPage() {
  return (
    // กรอบ indigo รอบ "กระดาษ" cream เหมือนแบบปฏิทิน
    <Paper>
      <Suspense fallback={<CalendarSkeleton />}>
        <CalendarLoader />
      </Suspense>
    </Paper>
  );
}

async function CalendarLoader() {
  return <Calendar userKey={await getUserKey()} />;
}
