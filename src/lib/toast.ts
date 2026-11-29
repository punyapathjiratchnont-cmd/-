import { toast } from "sonner";

/** แถบแจ้งผลชั่วคราวพร้อมปุ่ม (เลิกทำ / ลองใหม่) ค้างไว้ 8 วินาที — แสดงด้วย Sonner ของ shadcn/ui */
export type Toast = { text: string; action?: { label: string; run: () => void }; tone?: "error" };

export function showToast({ text, action, tone }: Toast) {
  const options = { duration: 8000, action: action ? { label: action.label, onClick: action.run } : undefined };
  if (tone === "error") toast.error(text, options);
  else toast(text, options);
}
