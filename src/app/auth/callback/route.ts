import { NextResponse, type NextRequest } from "next/server";
import { safePath } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";

/** ปลายทางของทั้ง magic link และ Google: แลก code เป็น session แล้วพาไปหน้าต่อ */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safePath(searchParams.get("next")), origin));
    console.error("[auth/callback] แลก code ไม่สำเร็จ:", error.code, error.message);
  } else {
    // Supabase ส่งสาเหตุมาใน query เช่น ลิงก์หมดอายุหรือถูกใช้ไปแล้ว
    console.error("[auth/callback] ไม่มี code:", searchParams.get("error_code"), searchParams.get("error_description"));
  }
  return NextResponse.redirect(new URL("/login?error=link", origin));
}
