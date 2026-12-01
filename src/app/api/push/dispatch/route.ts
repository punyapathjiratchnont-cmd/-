import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { dispatchNotifications } from "@/lib/push";

export const maxDuration = 60;

/** ให้งานตั้งเวลา (pg_cron + pg_net หรือ Vercel Cron) เรียกส่งการแจ้งเตือนที่ค้าง */
async function handle(request: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const a = Buffer.from(given, "utf8");
  const b = Buffer.from(secret, "utf8");
  const ok = b.length > 0 && a.length === b.length && timingSafeEqual(a, b);
  if (!ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const result = await dispatchNotifications();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[push:dispatch]", err);
    return NextResponse.json({ error: "dispatch_failed" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

export const GET = handle;
export const POST = handle;
