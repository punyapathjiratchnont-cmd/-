import type { MetadataRoute } from "next";
import { APP } from "@/lib/th";

// ทำให้เว็บ "ติดตั้งเป็นแอป" ได้: มือถือ → เมนูเบราว์เซอร์ → เพิ่มลงหน้าจอหลัก / คอม → ไอคอนติดตั้งที่แถบที่อยู่
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/my",
    name: APP.name,
    short_name: APP.short,
    description: APP.description,
    start_url: "/stats",
    scope: "/",
    display: "standalone",
    background_color: "#f3f4f0",
    theme_color: "#282b4a",
    lang: "th",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
