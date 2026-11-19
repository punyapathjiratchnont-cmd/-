import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

/**
 * Auth.js (NextAuth v5) config.
 * - ใช้ JWT session (เก็บใน cookie) จึงยังไม่ต้องมีฐานข้อมูล
 * - AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET / AUTH_SECRET ถูกอ่านอัตโนมัติจาก env
 * - trustHost: ให้ทำงานถูกต้องบน Vercel (รวม preview deployments)
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  trustHost: true,
  pages: {
    signIn: "/login",
  },
});
