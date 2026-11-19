"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/hooks/use-settings";
import type { TKey } from "@/lib/i18n";

const ICON = {
  calendar: (
    <>
      <rect x="3" y="4.5" width="18" height="16" rx="3" />
      <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
    </>
  ),
  tasks: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l3 3 5-6" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2.5" />
      <circle cx="8" cy="17" r="2.5" />
    </>
  ),
} as const;

const ITEMS: { href: string; key: TKey; icon: keyof typeof ICON }[] = [
  { href: "/calendar", key: "nav.calendar", icon: "calendar" },
  { href: "/tasks", key: "nav.tasks", icon: "tasks" },
  { href: "/settings", key: "nav.settings", icon: "settings" },
];

function Icon({ name }: { name: keyof typeof ICON }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON[name]}
    </svg>
  );
}

/**
 * เมนูหลัก
 * - จอใหญ่: ปุ่มทรงแคปซูลใน header (ไฮไลต์หน้าปัจจุบัน สูง 44px)
 * - มือถือ: แถบเมนูติดขอบล่างจอ ปุ่มกว้างเท่ากัน สูง 64px นิ้วโป้งกดง่าย
 */
export function MainNav() {
  const pathname = usePathname();
  const t = useT();

  return (
    <>
      <nav aria-label={t("nav.main")} className="hidden items-center gap-1 sm:flex">
        {ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-2 rounded-full px-5 text-base font-medium transition-colors ${
                active ? "bg-indigo text-cream" : "hover:bg-cream-dark"
              }`}
            >
              <Icon name={item.icon} />
              {t(item.key)}
            </Link>
          );
        })}
      </nav>

      <nav
        aria-label={t("nav.main")}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t-2 border-indigo bg-cream pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                active ? "bg-indigo text-cream" : "active:bg-cream-dark"
              }`}
            >
              <Icon name={item.icon} />
              {t(item.key)}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
