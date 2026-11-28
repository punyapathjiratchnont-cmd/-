"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** แถบข้างของแอป — ซ่อนบนหน้าทำบัตรสมาชิก */
export function AppAside({ children }: { children: ReactNode }) {
  if (usePathname() === "/welcome") return null;
  return (
    <aside className="flex shrink-0 items-center justify-end gap-5 px-5 py-3 sm:sticky sm:top-0 sm:h-dvh sm:w-[232px] sm:flex-col sm:items-stretch sm:justify-start sm:border-r sm:border-line sm:bg-surface sm:px-4 sm:py-6">
      {children}
    </aside>
  );
}
