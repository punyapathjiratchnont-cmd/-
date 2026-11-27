/** ประเภทการแจ้งเตือนที่ผู้ใช้ปิด Push ได้ ("ถูกมอบงาน" และ "ขอเลื่อน" ปิดไม่ได้ จึงไม่อยู่ในนี้) */
export const PREF_LABELS = {
  accepted: "เพื่อนรับงานที่ฉันมอบ",
  rejected: "เพื่อนปฏิเสธงาน",
  postpone_answered: "คำตอบเรื่องขอเลื่อน",
  review_requested: "มีงานส่งให้ฉันตรวจ",
  changes_requested: "ผู้ตรวจขอแก้",
  approved: "ผู้ตรวจอนุมัติ",
  nudge: "ถูกสะกิด",
  help: "ถูกขอให้ช่วย",
  mention: "ถูกพูดถึงในคอมเมนต์",
  due_soon: "งานใกล้ครบกำหนด",
  pending_reminder: "งานที่ยังไม่ตอบรับเกิน 24 ชม.",
  daily_reminder: "เตือนอัปเดตประจำวัน",
  progress: "ความคืบหน้างานร่วมที่ฉันประสาน",
} as const;

export const PREF_TYPES = Object.keys(PREF_LABELS) as (keyof typeof PREF_LABELS)[];
