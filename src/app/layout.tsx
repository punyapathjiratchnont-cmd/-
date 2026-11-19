import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Anton, Gloock, Noto_Sans_Thai, Noto_Serif_Thai } from "next/font/google";
import { AuthNav, AuthNavFallback } from "@/components/auth-nav";
import { MainNav } from "@/components/main-nav";
import { ReminderWatcher } from "@/components/reminder-watcher";
import { getOptionalUser } from "@/lib/auth";
import { AUTH_ENABLED, GUEST_KEY } from "@/lib/auth-config";
import "./globals.css";

const gloock = Gloock({
  variable: "--font-gloock",
  subsets: ["latin"],
  weight: "400",
});

const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin"],
  weight: "400",
});

const notoSansThai = Noto_Sans_Thai({
  variable: "--font-noto-sans-thai",
  subsets: ["thai", "latin"],
});

// ใช้เป็น fallback ของ Gloock เวลาหัวข้อเป็นภาษาไทย
const notoSerifThai = Noto_Serif_Thai({
  variable: "--font-noto-serif-thai",
  subsets: ["thai", "latin"],
  weight: ["700", "900"],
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
  appleWebApp: { capable: true, title: "Calender", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#282b4a",
};

/** ตัวเช็คแจ้งเตือนงาน — ต้องรู้ว่าผู้ใช้คือใคร (ปิดล็อคอินอยู่ = guest) ถ้ายังไม่ล็อคอินก็ไม่ทำงาน */
async function Reminders() {
  const key = AUTH_ENABLED ? ((await getOptionalUser())?.email ?? null) : GUEST_KEY;
  return key ? <ReminderWatcher userKey={key} /> : null;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: สคริปต์ด้านล่างตั้ง data-theme / lang ก่อน React เริ่มทำงาน
    <html
      lang="th"
      data-theme="day"
      suppressHydrationWarning
      className={`${gloock.variable} ${anton.variable} ${notoSansThai.variable} ${notoSerifThai.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SETTINGS_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-cream text-indigo">
        <header className="flex items-center justify-between gap-4 border-b-2 border-indigo px-4 py-3 sm:px-6">
          <Link href="/" className="font-display text-3xl lowercase leading-none">
            calender
          </Link>
          <div className="flex items-center gap-3">
            <Suspense fallback={null}>
              <MainNav />
            </Suspense>
            {AUTH_ENABLED ? (
              <Suspense fallback={<AuthNavFallback />}>
                <AuthNav />
              </Suspense>
            ) : null}
          </div>
        </header>
        <Suspense fallback={null}>
          <Reminders />
        </Suspense>
        {/* pb-16: เว้นที่ไม่ให้แถบเมนูล่าง (มือถือ) บังเนื้อหา */}
        <div className="flex flex-1 flex-col pb-16 sm:pb-0">{children}</div>
      </body>
    </html>
  );
}
