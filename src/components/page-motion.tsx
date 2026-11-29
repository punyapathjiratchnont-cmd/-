"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** ใส่แอนิเมชันเปลี่ยนหน้าเบาๆ ให้ทุกหน้าอัตโนมัติเมื่อเปลี่ยนเส้นทาง */
export function PageMotion({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="ui-page-enter flex min-w-0 flex-1 flex-col">
      {children}
    </div>
  );
}
