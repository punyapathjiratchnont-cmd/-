"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/todo", label: "งานของฉัน · กองกลาง" },
  { href: "/tasks/board", label: "บอร์ดทีม" },
  { href: "/search", label: "ค้นหา" },
];

/** สลับมุมมองงาน: To-do (งานของฉัน + กองกลาง), บอร์ดทีม, ค้นหา */
export function TaskTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="มุมมองงาน" className="flex w-full gap-1 rounded-2xl border border-line bg-surface p-1 sm:w-auto sm:self-start">
      {TABS.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn("flex min-h-11 flex-auto items-center justify-center rounded-xl px-2 text-center text-sm font-semibold sm:flex-none sm:px-4 sm:text-[15px]", active ? "bg-brand text-on-brand" : "text-ink-2 hover:bg-subtle")}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
