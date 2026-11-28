/** สีบัตรที่เลือกได้ (ตรงกับ check constraint ในฐานข้อมูล) */
export const CARD_COLORS = {
  purple: { main: "#7A4FC9", tint: "#EEE6FB", ink: "#3E2470" },
  red: { main: "#D2453B", tint: "#FBE5E2", ink: "#6E1D17" },
  green: { main: "#55794A", tint: "#E3ECD8", ink: "#2C4323" },
  sky: { main: "#2F9BD6", tint: "#DDF0FB", ink: "#11466A" },
  yellow: { main: "#D9A21B", tint: "#FBF0CF", ink: "#5C4205" },
  navy: { main: "#2B3FA8", tint: "#E1E5F8", ink: "#16205A" },
  orange: { main: "#E5762A", tint: "#FCE7D5", ink: "#6A300A" },
} as const;
export type CardColor = keyof typeof CARD_COLORS;
