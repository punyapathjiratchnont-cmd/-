import type { MetadataRoute } from "next";

// ทำให้เว็บ "ติดตั้งเป็นแอป" ได้: มือถือ → เมนูเบราว์เซอร์ → เพิ่มลงหน้าจอหลัก / คอม → ไอคอนติดตั้งที่แถบที่อยู่
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Calender",
    short_name: "Calender",
    description: "ปฏิทินรายเดือน + รายการงาน (to-do list) ในที่เดียว",
    start_url: "/calendar",
    scope: "/",
    display: "standalone",
    background_color: "#eeebda",
    theme_color: "#282b4a",
    lang: "th",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
