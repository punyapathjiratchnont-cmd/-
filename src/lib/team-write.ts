import "server-only";
import type { FormState } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";
import { parseForm, type FormName, type FormValues } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { ERR } from "@/lib/th";

type DB = Awaited<ReturnType<typeof createClient>>;
type Result = { data: unknown[] | null; error: { code?: string; message: string } | null };

/**
 * เขียนข้อมูลของทีม (ปฏิทิน, to-do): ตรวจด้วย schema เดียวกับฟอร์ม สิทธิ์บังคับด้วย RLS
 * ทุกคำสั่งต้อง select กลับมา — ได้ 0 แถวแปลว่าเพื่อนลบไปก่อนแล้วหรือไม่มีสิทธิ์
 */
export async function teamWrite<N extends FormName>(
  schema: N,
  formData: FormData,
  run: (db: DB, d: FormValues<N>, userId: string) => PromiseLike<Result>,
): Promise<FormState> {
  const user = await getCurrentUser();
  const parsed = parseForm(schema, formData);
  if (!parsed.ok) return { error: parsed.error };
  const { data, error } = await run(await createClient(), parsed.data, user.id);
  if (error) {
    if (error.code === "23505") return {}; // มีอยู่แล้ว (เช่น กดรับงานซ้ำ) ถือว่าสำเร็จ
    console.error("[team]", error.code, error.message);
    if (error.code === "23514" && "message" in error && /[ก-๙]/.test(error.message ?? "")) return { error: error.message };
    return { error: error.code === "23503" ? ERR.goneAlready : error.code === "23514" ? ERR.invalid : ERR.generic };
  }
  return data?.length ? {} : { error: ERR.goneAlready };
}
