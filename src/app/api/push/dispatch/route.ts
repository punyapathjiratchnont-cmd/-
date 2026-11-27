import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { dispatchNotifications } from "@/lib/push";

/** ให้งานตั้งเวลา (pg_cron + pg_net หรือ Vercel Cron) เรียกส่งการแจ้งเตือนที่ค้าง */
async function handle(request: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const ok = secret.length > 0 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await dispatchNotifications());
}

export const GET = handle;
export const POST = handle;
