import type { MetadataRoute } from "next";

// ทำให้เว็บ "ติดตั้งเป็นแอป" ได้: มือถือ → เมนูเบราว์เซอร์ → เพิ่มลงหน้าจอหลัก / คอม → ไอคอนติดตั้งที่แถบที่อยู่
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/my",
    name: "Calender — งานทีม",
    short_name: "งานทีม",
    description: "จัดงานทีมที่ทุกคนเท่ากัน มอบงาน ตอบรับ และอัปเดตประจำวัน",
    start_url: "/my",
    scope: "/",
    display: "standalone",
    background_color: "#f3f4f0",
    theme_color: "#2b3fd6",
    lang: "th",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
