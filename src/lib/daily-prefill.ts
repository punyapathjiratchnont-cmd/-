// เติมฟอร์มอัปเดตประจำวันจากงานจริง (ไม่มี import เพื่อทดสอบด้วย node ได้ตรง ๆ)

type PrefillTask = {
  title: string;
  owner_id: string | null;
  status: string;
  due_date: string | null;
  completed_at: string | null;
  is_blocked: boolean;
};

/** วันที่ตามเวลาไทยแบบ "YYYY-MM-DD" */
const bkkDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(iso));

const dayBefore = (key: string) => {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

const lines = (list: PrefillTask[]) => list.map((t) => `• ${t.title}`).join("\n");

/**
 * เมื่อวาน = งานของฉันที่ปิดเมื่อวาน (เวลาไทย)
 * วันนี้ = งานของฉันที่กำลังทำ หรือถึงกำหนดวันนี้/เลยมาแล้วและยังไม่เสร็จ
 * ติดขัด = งานของฉันที่ติดธงติดขัดและยังไม่เสร็จ
 */
export function dailyPrefill(tasks: PrefillTask[], me: string, today: string) {
  const mine = tasks.filter((t) => t.owner_id === me);
  const yesterday = dayBefore(today);
  return {
    yesterday: lines(mine.filter((t) => t.status === "done" && t.completed_at && bkkDay(t.completed_at) === yesterday)),
    today: lines(mine.filter((t) => !["done", "pending", "pool"].includes(t.status) && (t.status === "doing" || (t.due_date !== null && t.due_date <= today)))),
    blockers: lines(mine.filter((t) => t.is_blocked && t.status !== "done")),
  };
}
