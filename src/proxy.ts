import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_ENABLED, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

/** หน้าที่ต้องล็อคอิน (หน้าอื่นแค่ต่ออายุ session) */
const PROTECTED = ["/settings", "/teams", "/my", "/todo", "/tasks", "/stats", "/goals", "/members", "/board", "/pool", "/task", "/welcome", "/join", "/daily", "/team", "/notifications", "/search"];

/**
 * ต่ออายุ token ของ Supabase และเด้งคนที่ยังไม่ล็อคอินไป /login
 * ไม่ใช่ที่ป้องกันข้อมูลจริง — ตัวกันจริงคือ RLS ในฐานข้อมูล และ getCurrentUser()
 */
export async function proxy(request: NextRequest) {
  if (!AUTH_ENABLED) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const { pathname, search } = request.nextUrl;
  // เปิดแอปแล้วเจอหน้าแรก (สรุปสถิติ) เสมอ
  if (data?.claims && pathname === "/") {
    const home = NextResponse.redirect(new URL("/stats", request.url));
    response.cookies.getAll().forEach((cookie) => home.cookies.set(cookie));
    return home;
  }
  if (!data?.claims && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const url = new URL("/login", request.url);
    url.searchParams.set("callbackUrl", pathname + search);
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ["/", "/settings/:path*", "/teams/:path*", "/my", "/todo", "/tasks", "/tasks/:path*", "/stats", "/goals", "/goals/:path*", "/members", "/board", "/pool", "/task/:path*", "/welcome", "/join/:path*", "/daily", "/team", "/notifications/:path*", "/search", "/login"],
};
