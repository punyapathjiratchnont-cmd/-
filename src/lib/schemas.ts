import { z } from "zod";

// กติกาฟอร์มชุดเดียว ใช้ตรวจทั้งในเบราว์เซอร์ (React Hook Form) และบนเซิร์ฟเวอร์ (Server Actions)
const date = z.iso.date({ error: "เลือกวันที่" });
const reason = (label: string) => z.string().trim().min(1, { error: label }).max(500, { error: "ยาวเกิน 500 ตัวอักษร" });

export const postponeSchema = z.object({ date, reason: reason("ใส่เหตุผลสั้นๆ") });
export const rejectSchema = z.object({ reason: reason("ใส่เหตุผลที่ปฏิเสธ") });
export const changesSchema = z.object({ note: reason("บอกสั้นๆ ว่าต้องแก้อะไร") });
export const counterSchema = z.object({ date });

export type PostponeForm = z.infer<typeof postponeSchema>;
export type RejectForm = z.infer<typeof rejectSchema>;
export type ChangesForm = z.infer<typeof changesSchema>;
export type CounterForm = z.infer<typeof counterSchema>;
