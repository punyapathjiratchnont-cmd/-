import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";

export type CurrentUser = {
  name: string;
  email: string;
  image: string | null;
};

/** คืนผู้ใช้ที่ล็อคอิน หรือ null (ไม่ redirect) — เรียกภายใต้ <Suspense> เท่านั้น */
export async function getOptionalUser(): Promise<CurrentUser | null> {
  // บังคับให้อ่านตอน request (Cache Components ห้ามใช้ค่าสุ่มตอน prerender)
  await connection();
  const session = await auth();
  if (!session?.user?.email) return null;
  return {
    name: session.user.name ?? session.user.email,
    email: session.user.email,
    image: session.user.image ?? null,
  };
}

/** ใช้ในหน้าที่ต้องล็อคอิน: ถ้ายังไม่ล็อคอินจะเด้งไป /login */
export async function getCurrentUser(): Promise<CurrentUser> {
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  return user;
}
