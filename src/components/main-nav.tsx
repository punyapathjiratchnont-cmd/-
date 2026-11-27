"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/hooks/use-settings";
import type { TKey } from "@/lib/i18n";

const ICON = {
  settings: (
    <>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2.5" />
      <circle cx="8" cy="17" r="2.5" />
    </>
  ),
} as const;

type IconName = keyof typeof ICON | "tasks" | "teams" | "board" | "pool";

/** ไอคอนจาก Figma ใช้เป็น mask เพื่อให้เปลี่ยนสีตามสถานะได้ */
const FIGMA_ICON: Partial<Record<IconName, string>> = {
  tasks: "/figma/check.svg",
  teams: "/figma/users.svg",
  board: "/figma/cols.svg",
  pool: "/figma/inbox.svg",
};

const ITEMS: { href: string; key: TKey; icon: IconName }[] = [
  { href: "/my", key: "nav.tasks", icon: "tasks" },
  { href: "/board", key: "nav.board", icon: "board" },
  { href: "/pool", key: "nav.pool", icon: "pool" },
  { href: "/teams", key: "nav.teams", icon: "teams" },
  { href: "/settings", key: "nav.settings", icon: "settings" },
];

function Icon({ name, className }: { name: IconName; className: string }) {
  const src = FIGMA_ICON[name];
  if (src) {
    return <span aria-hidden="true" className={`shrink-0 bg-current ${className}`} style={{ mask: `url(${src}) center / contain no-repeat` }} />;
  }
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON[name as keyof typeof ICON]}
    </svg>
  );
}

/**
 * เมนูหลักตาม Figma
 * - จอใหญ่ (D1): รายการแนวตั้งในแถบข้าง
 * - มือถือ (M1): แถบแท็บติดขอบล่าง
 */
export function MainNav() {
  const pathname = usePathname();
  const t = useT();

  return (
    <>
      <nav aria-label={t("nav.main")} className="hidden flex-col gap-0.5 sm:flex">
        {ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-[9px] text-sm ${
                active ? "bg-brand-soft font-semibold text-brand" : "font-medium hover:bg-subtle"
              }`}
            >
              <Icon name={item.icon} className="size-[18px]" />
              {t(item.key)}
            </Link>
          );
        })}
      </nav>

      <nav
        aria-label={t("nav.main")}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden"
      >
        {ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-[3px] py-1 text-[11px] leading-4 ${
                active ? "font-semibold text-brand" : "font-medium text-ink-3"
              }`}
            >
              <Icon name={item.icon} className="size-[22px]" />
              {t(item.key)}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
