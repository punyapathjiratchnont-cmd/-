"use client";

import { CalendarDays, House, KanbanSquare, ListTodo, Sun, UserCheck, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/notification-bell";
import { MODES } from "@/lib/th";
import { cn } from "@/lib/utils";

/** โหมดทั้งหมดของแอป — เพิ่มโหมดใหม่ที่นี่ที่เดียว (short = ชื่อในเม็ดยาของหน้าที่เปิดอยู่) */
const ITEMS: { href: string; label: string; short: string; icon: LucideIcon }[] = [
  { href: "/stats", label: "หน้าแรก", short: "หน้าแรก", icon: House },
  { href: "/my", label: MODES.calendar, short: "ปฏิทิน", icon: CalendarDays },
  { href: "/tasks", label: "งาน", short: "งาน", icon: KanbanSquare },
  { href: "/todo", label: MODES.todo, short: "To-do", icon: ListTodo },
  { href: "/daily", label: "อัปเดตประจำวัน", short: "รายวัน", icon: Sun },
  { href: "/team", label: "ภาพรวมทีม", short: "ภาพรวม", icon: UserCheck },
  { href: "/members", label: "สมาชิกในทีม", short: "สมาชิก", icon: Users },
];

/**
 * แถบนำทางลอยด้านล่าง (ทุกขนาดจอ): หน้าที่เปิดอยู่เป็นเม็ดยาสีครามมีชื่อ ที่เหลือเป็นไอคอน
 * แสดงเฉพาะหน้าที่เป็นโหมด จึงไม่โผล่ในหน้าเข้าสู่ระบบหรือทำบัตร
 */
export function ModeBar() {
  const pathname = usePathname();
  const inGoalsSubroute = pathname.startsWith("/goals/");
  const inTasksSubroute = pathname.startsWith("/tasks/") || pathname === "/pool" || pathname === "/search";
  if (!inGoalsSubroute && !inTasksSubroute && !ITEMS.some((item) => item.href === pathname)) return null;

  return (
    <>
      {/* mode-bar: globals.css ใช้ class นี้เว้นที่ด้านล่างของหน้า */}
      <nav
        aria-label={MODES.title}
        className="mode-bar ui-pop-in fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex w-max max-w-[calc(100%-1rem)] items-center gap-1 overflow-x-auto rounded-2xl border border-line bg-surface/95 p-1.5 shadow-lg backdrop-blur-md"
      >
        {ITEMS.map(({ href, label, short, icon: Icon }) => {
          const active = pathname === href || (href === "/todo" && inGoalsSubroute) || (href === "/tasks" && inTasksSubroute);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              aria-label={label}
              title={label}
              className={cn(
                "group flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl transition-all duration-200 active:scale-95",
                active
                  ? "bg-brand px-4 text-sm font-semibold text-on-brand shadow-xs"
                  : "w-11 text-ink-2 hover:-translate-y-0.5 hover:bg-subtle hover:text-ink",
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn(
                  "size-5 shrink-0 transition-transform duration-200",
                  active ? "scale-105" : "group-hover:scale-110",
                )}
              />
              {active ? <span className="ui-pop-in whitespace-nowrap">{short}</span> : null}
            </Link>
          );
        })}
      </nav>
      <NotificationBell />
    </>
  );
}
