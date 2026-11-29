"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { NAV } from "@/lib/th";

/** ไอคอนจาก Figma ใช้เป็น mask เพื่อเปลี่ยนสีตามสถานะได้ ส่วนที่ Figma ไม่มีวาดด้วย SVG ชุดเดียวกัน */
const FIGMA: Record<string, string> = {
  my: "/figma/check.svg",
  team: "/figma/users.svg",
  board: "/figma/cols.svg",
  pool: "/figma/inbox.svg",
};
const DRAWN: Record<string, ReactNode> = {
  daily: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
    </>
  ),
  bell: <path d="M6 9.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5M10 19.5a2 2 0 0 0 4 0" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  teams: (
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="3" />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2.5" />
      <circle cx="8" cy="17" r="2.5" />
    </>
  ),
};

function Icon({ name, className }: { name: string; className: string }) {
  if (FIGMA[name]) {
    return <span aria-hidden="true" className={`shrink-0 bg-current ${className}`} style={{ mask: `url(${FIGMA[name]}) center / contain no-repeat` }} />;
  }
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {DRAWN[name]}
    </svg>
  );
}

type Item = { href: string; label: string; icon: string };

/** คอม: เมนูด้านซ้ายครบทุกหน้า */
const DESKTOP: Item[] = [
  { href: "/my", label: NAV.my, icon: "my" },
  { href: "/board", label: NAV.board, icon: "board" },
  { href: "/pool", label: NAV.pool, icon: "pool" },
  { href: "/daily", label: NAV.daily, icon: "daily" },
  { href: "/team", label: NAV.team, icon: "team" },
  { href: "/notifications", label: NAV.notifications, icon: "bell" },
  { href: "/search", label: NAV.search, icon: "search" },
  { href: "/teams", label: NAV.teams, icon: "teams" },
  { href: "/settings", label: NAV.settings, icon: "settings" },
];
/** มือถือ: แถบล่าง 4 ปุ่มตามคู่มือ */
const MOBILE: Item[] = [
  { href: "/my", label: NAV.my, icon: "my" },
  { href: "/team", label: NAV.teamShort, icon: "team" },
  { href: "/daily", label: NAV.dailyShort, icon: "daily" },
  { href: "/notifications", label: NAV.notifications, icon: "bell" },
];

const isActive = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`) || (href === "/team" && ["/board", "/pool"].includes(pathname));

function Badge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="ml-auto min-w-5 rounded-full bg-danger px-1.5 text-center text-[11px] font-bold leading-5 text-white">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> {NAV.unread}</span>
    </span>
  );
}

export function MainNav({ unread = 0 }: { unread?: number }) {
  const pathname = usePathname();
  // หน้าทำบัตร: ยังไม่ให้ไปหน้าอื่นจนกว่าจะกรอกครบ
  if (pathname === "/welcome") return null;

  return (
    <>
      <nav aria-label={NAV.main} className="hidden flex-col gap-0.5 sm:flex">
        {DESKTOP.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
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
              {item.label}
              {item.icon === "bell" ? <Badge count={unread} /> : null}
            </Link>
          );
        })}
      </nav>

      <Link
        href="/my?new=1"
        aria-label={NAV.newTask}
        className="fixed right-5 bottom-[calc(92px+env(safe-area-inset-bottom))] z-30 flex size-14 items-center justify-center rounded-full bg-brand text-3xl text-on-brand shadow-lg sm:hidden"
      >
        +
      </Link>
      <nav
        aria-label={NAV.main}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden"
      >
        {MOBILE.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-12 flex-col items-center gap-[3px] py-1 text-[11px] leading-4 ${
                active ? "font-semibold text-brand" : "font-medium text-ink-3"
              }`}
            >
              <Icon name={item.icon} className="size-[22px]" />
              {item.label}
              {item.icon === "bell" && unread ? (
                <span className="absolute top-0 left-1/2 ml-1.5 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-4 text-white">
                  {unread > 99 ? "99+" : unread}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
