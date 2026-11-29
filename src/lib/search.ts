// ค้นหาและกรองงาน (ไม่มี import เพื่อทดสอบด้วย node ได้ตรง ๆ)

export type SearchFilters = { q: string; owner: string; status: string; due: string; project: string; label: string; priority: string; reviewer?: string };
export const EMPTY_FILTERS: SearchFilters = { q: "", owner: "", status: "", due: "", project: "", label: "", priority: "" };

type SearchTask = {
  title: string;
  description: string;
  owner_id: string | null;
  reviewer_id: string | null;
  project_id: string;
  status: string;
  due_date: string | null;
  priority: number;
  labels: string[];
};

/** ตัดช่องว่าง/ตัวพิมพ์ใหญ่ และวรรณยุกต์ซ้อนที่พิมพ์ผิดลำดับ ให้ค้นไทยได้แม้พิมพ์ไม่ครบคำ */
export const normalize = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

const addDays = (key: string, days: number) => {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * ทุกคำที่พิมพ์ (แยกด้วยช่องว่าง) ต้องเจอบางส่วนในชื่องาน รายละเอียด ชื่อคน แท็ก หรือชื่อโปรเจกต์
 * ใช้การหา "ส่วนของคำ" จึงพิมพ์ไทยไม่ครบคำก็เจอ เช่น "ออกแบ" เจอ "ออกแบบหน้าแรก"
 */
export function searchTasks<T extends SearchTask>(
  tasks: T[],
  f: SearchFilters,
  ctx: { me: string; today: string; names: Record<string, string>; projects: Record<string, string> },
): T[] {
  const words = normalize(f.q).split(" ").filter(Boolean);
  const weekEnd = addDays(ctx.today, 7);
  return tasks.filter((t) => {
    if (words.length) {
      const hay = normalize([t.title, t.description, t.owner_id ? ctx.names[t.owner_id] : "", ctx.projects[t.project_id] ?? "", ...t.labels].join(" "));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    if (f.owner && t.owner_id !== (f.owner === "me" ? ctx.me : f.owner)) return false;
    if (f.reviewer && t.reviewer_id !== (f.reviewer === "me" ? ctx.me : f.reviewer)) return false;
    if (f.status && t.status !== f.status) return false;
    if (f.project && t.project_id !== f.project) return false;
    if (f.label && !t.labels.includes(f.label)) return false;
    if (f.priority && String(t.priority) !== f.priority) return false;
    if (f.due === "late" && !(t.due_date && t.due_date < ctx.today && t.status !== "done")) return false;
    if (f.due === "today" && t.due_date !== ctx.today) return false;
    if (f.due === "week" && !(t.due_date && t.due_date >= ctx.today && t.due_date <= weekEnd)) return false;
    return true;
  });
}
