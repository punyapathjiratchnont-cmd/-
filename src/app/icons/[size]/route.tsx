import { ImageResponse } from "next/og";

const SIZES = new Set([180, 192, 512]);

/** ไอคอนแอป (PNG) วาดจากโค้ด: ปฏิทินสี cream บนพื้น indigo + เครื่องหมายถูก — ใช้ใน manifest / favicon / apple-touch-icon */
export async function GET(_req: Request, ctx: RouteContext<"/icons/[size]">) {
  const { size } = await ctx.params;
  const px = SIZES.has(Number(size)) ? Number(size) : 512;
  // วาดไว้ในโซนปลอดภัยกลางภาพ (~62%) เพื่อให้ใช้เป็น maskable icon ได้ด้วย
  const art = Math.round(px * 0.62);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#2b3fd6",
        }}
      >
        <svg width={art} height={art} viewBox="0 0 100 100">
          <rect x="6" y="14" width="88" height="80" rx="14" fill="#ffffff" />
          <path d="M6 40H94" stroke="#2b3fd6" strokeWidth="5" />
          <rect x="27" y="3" width="9" height="22" rx="4.5" fill="#ffffff" />
          <rect x="64" y="3" width="9" height="22" rx="4.5" fill="#ffffff" />
          <path
            d="M29 68l14 14 28-30"
            stroke="#2b3fd6"
            strokeWidth="9"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
    { width: px, height: px },
  );
}
