"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/tasks", label: "งานของฉัน" },
  { href: "/pool", label: "กองกลาง" },
  { href: "/tasks/board", label: "บอร์ดทีม" },
  { href: "/search", label: "ค้นหา" },
];

/** สลับ "งานของฉัน" กับ "บอร์ดทีม" */
export function TaskTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="มุมมองงาน" className="flex max-w-full gap-1 self-start overflow-x-auto rounded-2xl border border-line bg-surface p-1">
      {TABS.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn("flex min-h-11 items-center rounded-xl px-4 text-[15px] font-semibold", active ? "bg-brand text-on-brand" : "text-ink-2 hover:bg-subtle")}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
