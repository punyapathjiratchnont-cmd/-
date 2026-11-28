/** แถบแจ้งผลชั่วคราวพร้อมปุ่ม (เลิกทำ / ลองใหม่) — AppClient เป็นคนแสดง */
export type Toast = { text: string; action?: { label: string; run: () => void }; tone?: "error" };

export function showToast(toast: Toast) {
  window.dispatchEvent(new CustomEvent<Toast>("calender:toast", { detail: toast }));
}
