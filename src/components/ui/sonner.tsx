"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

/** แถบแจ้งผลชั่วคราว ใช้สีจากโทเคน Figma (เปลี่ยนตามธีมกลางวัน/กลางคืนเองผ่านตัวแปร CSS) */
const Toaster = (props: ToasterProps) => (
  <Sonner
    className="toaster group"
    position="bottom-center"
    offset={{ bottom: 104 }}
    mobileOffset={{ bottom: 104 }}
    style={
      {
        "--normal-bg": "var(--ink)",
        "--normal-text": "var(--app)",
        "--normal-border": "var(--ink)",
        "--error-bg": "var(--danger)",
        "--error-text": "#fff",
        "--border-radius": "16px",
        fontFamily: "var(--font-plex)",
      } as React.CSSProperties
    }
    {...props}
  />
);

export { Toaster };
