/** ชิ้นส่วนหน้าตาตาม Figma (M4): กลุ่มรายการมีเส้นคั่น 1px และวงกลมตัวอักษรย่อ */
export const groupClass = "flex flex-col gap-px overflow-hidden rounded-2xl bg-line empty:hidden";
export const rowClass = "bg-surface px-4 py-3";
export const sectionTitleClass = "text-base font-bold";

const TONES = ["bg-done-soft text-done", "bg-brand-soft text-brand", "bg-pending-soft text-pending", "bg-todo-soft text-todo"];

export function Avatar({ name, seed }: { name: string; seed: string }) {
  const tone = TONES[[...seed].reduce((sum, c) => sum + c.charCodeAt(0), 0) % TONES.length];
  // สระหน้า (เ แ โ ใ ไ) ไม่ใช้เป็นอักษรย่อ
  const initial = [...name.trim().replace(/^[เแโใไ]/, "")][0]?.toUpperCase() ?? "?";
  return (
    <span aria-hidden="true" className={`flex size-[38px] shrink-0 items-center justify-center rounded-full text-[15px] font-semibold ${tone}`}>
      {initial}
    </span>
  );
}
