import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import { NavLoader } from "@/components/nav-loader";
import { QueryProvider } from "@/components/query-provider";
import { Toaster } from "@/components/ui/sonner";
import { APP } from "@/lib/th";
import "./globals.css";

const plex = IBM_Plex_Sans_Thai({
  variable: "--font-plex",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
});

// อ่านธีมจาก localStorage แล้วใส่ที่ <html> ก่อนวาดหน้าแรก → ไม่กะพริบสีผิด
const SETTINGS_SCRIPT = `try{var t=JSON.parse(localStorage.getItem("calender:settings")||"{}").theme;if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export const metadata: Metadata = {
  title: "Calender",
  description: APP.description,
  applicationName: "Calender",
  icons: {
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    shortcut: [{ url: "/icon-192.png", type: "image/png" }],
    apple: [{ url: "/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: APP.short, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#2b3fd6",
};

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
        <Suspense fallback={null}>
          <NavLoader />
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
