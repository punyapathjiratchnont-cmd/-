import { NextResponse, type NextRequest } from "next/server";
import { safePath } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** กดแจ้งเตือน: ทำเครื่องหมายว่าอ่านแล้ว แล้วพาไปตรงงานนั้น */
export async function GET(request: NextRequest, ctx: RouteContext<"/notifications/[id]">) {
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.redirect(new URL("/notifications", request.url));
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .select("url")
    .maybeSingle();
  return NextResponse.redirect(new URL(safePath(data?.url, "/notifications"), request.url));
}
