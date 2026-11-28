import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import { AuthNav, AuthNavFallback } from "@/components/auth-nav";
import { NavLoader } from "@/components/nav-loader";
import { QueryProvider } from "@/components/query-provider";
import { Toaster } from "@/components/ui/sonner";
import { ReminderWatcher } from "@/components/reminder-watcher";
import { getOptionalUser } from "@/lib/auth";
import { AUTH_ENABLED, GUEST_KEY } from "@/lib/supabase/config";
import "./globals.css";

const plex = IBM_Plex_Sans_Thai({
  variable: "--font-plex",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
});

// อ่านค่าตั้งค่า (ธีม/ภาษา) จาก localStorage แล้วใส่ที่ <html> ก่อนวาดหน้าแรก → ไม่กะพริบสีผิด
const SETTINGS_SCRIPT = `try{var s=JSON.parse(localStorage.getItem("calender:settings")||"{}"),d=document.documentElement;if(s.theme)d.dataset.theme=s.theme;if(s.lang)d.lang=s.lang}catch(e){}`;

export const metadata: Metadata = {
  title: "Calender",
  description: "ปฏิทินรายเดือน + รายการงาน (to-do list) ในที่เดียว",
  applicationName: "Calender",
  icons: {
    icon: [{ url: "/icons/192", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/180", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "งานทีม", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#2b3fd6",
};

/** ตัวเช็คแจ้งเตือนงาน — เปิดล็อคอินอยู่และยังไม่ล็อคอิน จะไม่ทำงาน */
async function Reminders() {
  const key = !AUTH_ENABLED || (await getOptionalUser()) ? GUEST_KEY : null;
  return key ? <ReminderWatcher userKey={key} /> : null;
}

export default function RootLayout({ children, panel }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: สคริปต์ด้านล่างตั้ง data-theme / lang ก่อน React เริ่มทำงาน
    <html
      lang="th"
      data-theme="day"
      suppressHydrationWarning
      className={`${plex.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SETTINGS_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-app text-ink sm:flex-row">
        <QueryProvider>
        {/* จอคอม: แถบข้างซ้าย / มือถือ: หัวเรื่องบางๆ + แถบเมนูล่าง (อยู่ใน MainNav) */}
        <aside className="flex shrink-0 items-center justify-between gap-5 px-5 py-3 sm:sticky sm:top-0 sm:h-dvh sm:w-[232px] sm:flex-col sm:items-stretch sm:justify-start sm:border-r sm:border-line sm:bg-surface sm:px-4 sm:py-6">
          <Link href="/" className="flex items-center gap-2.5 sm:px-2">
            <span className="flex size-8 items-center justify-center rounded-[10px] bg-brand font-bold text-white">C</span>
            <span className="text-[15px] font-bold">Calender</span>
          </Link>
          <Suspense fallback={null}>
            <NavLoader />
          </Suspense>
          {AUTH_ENABLED ? (
            <div className="sm:mt-auto">
              <Suspense fallback={<AuthNavFallback />}>
                <AuthNav />
              </Suspense>
            </div>
          ) : null}
        </aside>
        <Suspense fallback={null}>
          <Reminders />
        </Suspense>
        {/* pb-20: เว้นที่ไม่ให้แถบเมนูล่าง (มือถือ) บังเนื้อหา */}
        <div className="flex min-w-0 flex-1 flex-col pb-20 sm:pb-0">{children}</div>
        {panel}
        <Toaster />
        </QueryProvider>
      </body>
    </html>
  );
}
