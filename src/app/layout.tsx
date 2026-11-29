import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Fraunces, Noto_Serif_Thai } from "next/font/google";
import { NavLoader } from "@/components/nav-loader";
import { PageMotion } from "@/components/page-motion";
import { QueryProvider } from "@/components/query-provider";
import { Toaster } from "@/components/ui/sonner";
import { APP } from "@/lib/th";
import "./globals.css";

// อังกฤษ/ตัวเลขใช้ Fraunces ภาษาไทยใช้ Noto Serif Thai (มีเชิงเหมือนกัน)
const latin = Fraunces({ variable: "--font-latin", subsets: ["latin"], adjustFontFallback: false });
const thai = Noto_Serif_Thai({ variable: "--font-thai", subsets: ["thai"] });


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
  themeColor: "#282b4a",
  viewportFit: "cover",
};

export default function RootLayout({ children, panel }: LayoutProps<"/">) {
  return (
    <html
      lang="th"
      className={`${latin.variable} ${thai.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-app text-ink sm:flex-row">
        <QueryProvider>
        <Suspense fallback={null}>
          <NavLoader />
        </Suspense>
        <Suspense fallback={<div className="flex min-w-0 flex-1 flex-col">{children}</div>}>
          <PageMotion>{children}</PageMotion>
        </Suspense>
        {panel}
        <Toaster />
        </QueryProvider>
      </body>
    </html>
  );
}
