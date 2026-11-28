// คำศัพท์บนหน้าจอที่ใช้ซ้ำทุกหน้า (คู่มือข้อ 3.4: ใช้ชื่อเดิมตลอด) แก้คำที่นี่ที่เดียวแล้วเปลี่ยนทั้งแอป
// ข้อความเฉพาะหน้ายังอยู่ในไฟล์ของหน้านั้น ๆ

export const STATUS = {
  pool: "กองกลาง",
  pending: "รอตอบรับ",
  todo: "ต้องทำ",
  doing: "กำลังทำ",
  review: "รอตรวจ",
  done: "เสร็จ",
} as const;

export const TASK_TYPE = {
  single: "งานเดี่ยว",
  split: "แบ่งงานย่อย",
  together: "ทำพร้อมกัน",
  checklist: "ทุกคนทำเหมือนกัน",
} as const;

export const PRIORITY = { 4: "ปกติ", 1: "สูง" } as const;

export const REPEAT = {
  daily: "ทุกวัน",
  weekdays: "วันทำงาน",
  weekly: "ทุกสัปดาห์",
  monthly: "ทุกเดือน",
  yearly: "ทุกปี",
} as const;

/** ปุ่ม: บอกสิ่งที่เกิดขึ้นจริง */
export const ACTION = {
  accept: "รับงาน",
  postpone: "ขอเลื่อน",
  reject: "ปฏิเสธ",
  claim: "หยิบงานนี้",
  claimed: "หยิบแล้ว",
  sendReview: "ส่งตรวจ",
  approve: "อนุมัติ",
  requestChanges: "ขอแก้",
  acceptDate: "ยอมรับวันใหม่",
  counterDate: "เสนอวันอื่น",
  helpOffer: "ฉันช่วยได้",
  askHelp: "ขอความช่วยเหลือ",
  nudge: "สะกิด",
  watch: "ติดตามงานนี้",
  unwatch: "เลิกติดตาม",
  undo: "เลิกทำ",
  retry: "ลองใหม่",
  cancel: "ยกเลิก",
  save: "บันทึก",
  addTask: "เพิ่มงาน",
  sendDaily: "ส่งอัปเดต",
  markAllRead: "อ่านทั้งหมด",
} as const;

/** เมนู */
export const NAV = {
  my: "งานของฉัน",
  board: "บอร์ดทีม",
  pool: "กองกลาง",
  daily: "อัปเดตประจำวัน",
  dailyShort: "อัปเดต",
  team: "ภาพรวมทีม",
  teamShort: "ทีม",
  notifications: "แจ้งเตือน",
  search: "ค้นหา",
  teams: "จัดการทีม",
  settings: "ตั้งค่า",
  newTask: "สร้างงานใหม่",
} as const;

/** ข้อความแจ้งผล */
export const MSG = {
  offline: "ออฟไลน์ ข้อมูลอาจไม่ใช่ล่าสุด แก้ไขได้เมื่อกลับมาออนไลน์",
  networkError: "เน็ตหลุด บันทึกไม่สำเร็จ",
  genericError: "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง",
  updated: "มีคนอัปเดตงานนี้เมื่อสักครู่",
  newVersion: "มีเวอร์ชันใหม่ แตะเพื่ออัปเดต",
  accepted: "รับงานแล้ว",
  claimedToast: "หยิบงานแล้ว อยู่ในงานของฉัน",
  noChange: "ไม่มีอะไรเปลี่ยน",
  emptyToday: "ยังไม่มีงานวันนี้ ลองหยิบจาก",
} as const;
