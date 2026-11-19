import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { AUTH_ENABLED } from "@/lib/auth-config";

/**
 * Proxy (เดิมเรียก middleware ใน Next ≤15): เช็คแบบ optimistic ว่าล็อคอินแล้วหรือยัง
 * ไม่ใช่ที่ป้องกันข้อมูลจริง — การตรวจสิทธิ์จริงทำใน getCurrentUser() ที่ src/lib/auth.ts
 */
export const proxy = AUTH_ENABLED
  ? auth((req) => {
      if (!req.auth) {
        const url = new URL("/login", req.nextUrl.origin);
        url.searchParams.set("callbackUrl", req.nextUrl.pathname);
        return NextResponse.redirect(url);
      }
    })
  : () => NextResponse.next(); // ปิดล็อคอินอยู่ (ดู src/lib/auth-config.ts)

export const config = {
  matcher: ["/calendar/:path*", "/tasks/:path*"],
};
