import { NextResponse } from "next/server";

const SIZES = new Set([180, 192, 512]);

/** ส่งต่อไปยังไฟล์ไอคอน PNG ใน public/ สำหรับลิงก์เก่าหรือ PWA ที่เรียก /icons/[size] */
export async function GET(req: Request, ctx: RouteContext<"/icons/[size]">) {
  const { size } = await ctx.params;
  const px = SIZES.has(Number(size)) ? Number(size) : 512;
  return NextResponse.redirect(new URL(`/icon-${px}.png`, req.url), 307);
}
