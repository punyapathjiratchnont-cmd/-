import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Anton, Gloock, Noto_Sans_Thai, Noto_Serif_Thai } from "next/font/google";
import { AuthNav, AuthNavFallback } from "@/components/auth-nav";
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

export const metadata: Metadata = {
  title: "Calender",
  description: "Calender web app",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="th"
      className={`${gloock.variable} ${anton.variable} ${notoSansThai.variable} ${notoSerifThai.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-cream text-indigo">
        <header className="flex items-center justify-between border-b-2 border-indigo px-6 py-4">
          <Link href="/" className="font-display text-3xl lowercase leading-none">
            calender
          </Link>
          <Suspense fallback={<AuthNavFallback />}>
            <AuthNav />
          </Suspense>
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
