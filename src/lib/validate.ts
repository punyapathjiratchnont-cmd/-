import { z } from "zod";

// ตรวจข้อมูลที่ส่งมาจากฟอร์มทุกครั้งฝั่งเซิร์ฟเวอร์ (ฐานข้อมูลตรวจซ้ำอีกชั้น)
const blankToNull = <T,>(v: T | "" | undefined) => (v === "" || v === undefined ? null : v);

export const id = z.uuid({ error: "ข้อมูลไม่ถูกต้อง" });
export const optId = z.union([z.literal(""), z.uuid()]).optional().transform(blankToNull);
export const str = (max: number) => z.string().max(max, { error: `ยาวเกิน ${max} ตัวอักษร` }).optional().transform((v) => v ?? "");
export const optDate = z.union([z.literal(""), z.iso.date()]).optional().transform(blankToNull);
export const optTime = z.union([z.literal(""), z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/)]).optional().transform(blankToNull);
export const flag = z.string().optional().transform((v) => v === "true" || v === "on");

export type Parsed<S extends z.ZodRawShape> = { ok: true; data: z.output<z.ZodObject<S>> } | { ok: false; error: string };

/** อ่าน FormData ตาม schema — ช่องที่ไม่รู้จักถูกทิ้ง */
export function readForm<S extends z.ZodRawShape>(formData: FormData, shape: S): Parsed<S> {
  const raw: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === "string" && !key.startsWith("$")) raw[key] = value.trim();
  });
  const result = z.object(shape).safeParse(raw);
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, error: result.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" };
}
