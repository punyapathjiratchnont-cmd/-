import { AVATAR } from "@/lib/th";

/** ชิ้นส่วนหน้าตาตาม Figma (M4): กลุ่มรายการมีเส้นคั่น 1px และวงกลมตัวอักษรย่อ */
export const groupClass = "flex flex-col gap-px overflow-hidden rounded-2xl bg-line empty:hidden";
export const rowClass = "bg-surface px-4 py-3";
export const sectionTitleClass = "text-base font-bold";

/** สีอวาตาร์ที่ผู้ใช้เลือกได้ (ตรงกับ check constraint ในฐานข้อมูล) */
export const AVATAR_COLORS = {
  brand: { tone: "bg-brand-soft text-brand", label: AVATAR.brand },
  done: { tone: "bg-done-soft text-done", label: AVATAR.done },
  pending: { tone: "bg-pending-soft text-pending", label: AVATAR.pending },
  todo: { tone: "bg-todo-soft text-todo", label: AVATAR.todo },
} as const;

export function Avatar({ name, color }: { name: string; color?: string }) {
  const tone = (AVATAR_COLORS[color as keyof typeof AVATAR_COLORS] ?? AVATAR_COLORS.todo).tone;
  // สระหน้า (เ แ โ ใ ไ) ไม่ใช้เป็นอักษรย่อ
  const initial = [...name.trim().replace(/^[เแโใไ]/, "")][0]?.toUpperCase() ?? "?";
  return (
    <span aria-hidden="true" className={`flex size-[38px] shrink-0 items-center justify-center rounded-full text-[15px] font-semibold ${tone}`}>
      {initial}
    </span>
  );
}
