import { cn } from "@/lib/utils";

function Bone({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("ui-shimmer rounded-lg", className)} />;
}

/** โครงโหลดของหน้าปฏิทินงาน (/my): กล่องแผนใหญ่ของเดือน + ตารางปฏิทิน 7×5 */
export function CalendarPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดปฏิทิน" className="flex flex-col gap-6">
      {/* แผนใหญ่ของเดือน */}
      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4">
        <Bone className="h-6 w-52" />
        <div className="flex flex-col gap-2">
          <Bone className="h-10 w-full rounded-xl" />
          <Bone className="h-10 w-3/4 rounded-xl" />
        </div>
        <div className="flex gap-2 pt-1">
          <Bone className="h-10 flex-1 rounded-xl" />
          <Bone className="h-10 w-24 rounded-xl" />
        </div>
      </section>

      {/* ตารางปฏิทินรายเดือน */}
      <section className="rounded-2xl border border-line bg-surface p-2 sm:p-4">
        <div className="mb-3 flex items-center gap-2">
          <Bone className="size-8 rounded-lg" />
          <Bone className="h-7 w-36 rounded-lg" />
          <Bone className="size-8 rounded-lg" />
          <Bone className="ml-auto h-8 w-16 rounded-lg" />
        </div>

        <div className="mb-1.5 grid grid-cols-7 gap-2 px-1">
          {Array.from({ length: 7 }).map((_, i) => (
            <Bone key={i} className="mx-auto h-4 w-6 rounded" />
          ))}
        </div>

        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line">
          {Array.from({ length: 35 }).map((_, i) => (
            <div key={i} className="flex min-h-16 flex-col gap-1.5 bg-surface p-1.5 sm:min-h-28">
              <Bone className="size-6 rounded-full" />
              {i % 5 === 1 || i % 7 === 3 ? <Bone className="h-4 w-4/5 rounded-md" /> : null}
              {i % 9 === 2 ? <Bone className="h-4 w-3/5 rounded-md" /> : null}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/** โครงโหลดของหน้า To-do list (/todo): แถบแท็ก + 2 คอลัมน์งานของเรา/งานกลาง + ปุ่มเพิ่มงาน */
export function TodoPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดรายการงาน" className="flex w-full flex-col gap-6">
      <div className="flex gap-2">
        <Bone className="h-8 w-16 rounded-full" />
        <Bone className="h-8 w-20 rounded-full" />
        <Bone className="h-8 w-24 rounded-full" />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {[0, 1].map((col) => (
          <section key={col} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <Bone className="h-6 w-32" />
              <Bone className="h-6 w-8 rounded-full" />
            </div>
            <div className="flex flex-col divide-y divide-line/60 px-4">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center gap-3 py-3.5">
                  <Bone className="size-5 shrink-0 rounded-full" />
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Bone className="h-4 w-3/4" />
                    <Bone className="h-3 w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <Bone className="h-11 w-32 rounded-full" />
    </div>
  );
}

/** โครงโหลดของหน้าภาพรวมทีม (/team): แถบแท็บสถานะ + ปุ่มรายคน + การ์ดสมาชิก */
export function TeamOverviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดภาพรวมทีม" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3">
        <div className="flex flex-wrap gap-2">
          <Bone className="h-9 w-24 rounded-xl" />
          <Bone className="h-9 w-24 rounded-xl" />
          <Bone className="h-9 w-24 rounded-xl" />
          <Bone className="h-9 w-24 rounded-xl" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Bone className="h-8 w-28 rounded-xl" />
          <Bone className="h-8 w-28 rounded-xl" />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Bone className="h-7 w-20 rounded-full" />
        <Bone className="h-7 w-28 rounded-full" />
        <Bone className="h-7 w-28 rounded-full" />
      </div>

      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <section key={i} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="flex items-center gap-3 border-b border-line/70 px-5 py-3.5">
              <Bone className="size-10 shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Bone className="h-4 w-36" />
                <Bone className="h-3 w-28" />
              </div>
              <Bone className="h-2 w-28 rounded-full" />
            </div>
            <div className="flex flex-col divide-y divide-line/60 px-5 py-2">
              {[0, 1].map((r) => (
                <div key={r} className="flex items-center gap-3 py-3">
                  <Bone className="size-5 shrink-0 rounded-full" />
                  <Bone className="h-4 flex-1 max-w-xs" />
                  <Bone className="ml-auto h-5 w-16 rounded-md" />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/** โครงโหลดของหน้าสมาชิกในทีม (/members): แถบจำนวน/ค้นหา + การ์ดรูปโปรไฟล์ 3 คอลัมน์ */
export function MembersPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดรายชื่อสมาชิก" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Bone className="h-7 w-24 rounded-full" />
          <Bone className="h-7 w-20 rounded-full" />
        </div>
        <Bone className="h-10 w-full max-w-64 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="flex items-center gap-4 p-5">
              <Bone className="size-20 shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Bone className="h-5 w-32" />
                <Bone className="h-3.5 w-24" />
                <Bone className="h-3 w-40" />
              </div>
            </div>
            <div className="h-1.5 w-full bg-subtle" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** โครงโหลดของหน้าอัปเดตประจำวัน (/daily) และหน้าฟอร์มทั่วไป */
export function FormPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดฟอร์ม" className="flex flex-col gap-4">
      <Bone className="h-12 w-full rounded-2xl" />
      <div className="flex flex-col gap-2">
        <Bone className="h-4 w-44" />
        <Bone className="h-24 w-full rounded-2xl" />
      </div>
      <div className="flex flex-col gap-2">
        <Bone className="h-4 w-40" />
        <Bone className="h-24 w-full rounded-2xl" />
      </div>
      <div className="flex flex-col gap-2">
        <Bone className="h-4 w-32" />
        <Bone className="h-12 w-full rounded-2xl" />
      </div>
      <Bone className="h-12 w-40 rounded-xl" />
    </div>
  );
}

/** โครงโหลดของหน้าแรก (/stats): การ์ดตัวเลขสรุป 4 ใบ + การ์ดรายละเอียด */
export function StatsPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดภาพรวม" className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
            <Bone className="h-3.5 w-20" />
            <Bone className="h-8 w-16" />
            <Bone className="h-3 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
            <Bone className="h-5 w-40" />
            <Bone className="h-16 w-full rounded-xl" />
            <Bone className="h-16 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** โครงโหลดของหน้าโปรเจกต์ (/goals/[id]): การ์ดหัวโปรเจกต์ + แผนงาน + รายการงาน */
export function ProjectViewSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดโปรเจกต์" className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
        <div className="flex items-center justify-between gap-2">
          <Bone className="h-7 w-44" />
          <Bone className="h-10 w-28 rounded-xl" />
        </div>
        <div className="flex gap-2">
          <Bone className="h-6 w-20 rounded-full" />
          <Bone className="h-6 w-16 rounded-full" />
        </div>
        <Bone className="h-2.5 w-full rounded-full" />
        <Bone className="h-16 w-full rounded-xl" />
      </div>
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
        <Bone className="h-5 w-28" />
        <Bone className="h-28 w-full rounded-2xl" />
      </div>
    </div>
  );
}
