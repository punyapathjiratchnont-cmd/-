import { CalendarDays, ListTodo, Sun, UserCheck, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { STATS } from "@/lib/th";

const SHORTCUTS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/my", label: "ปฏิทิน", icon: CalendarDays },
  { href: "/todo", label: "To-do", icon: ListTodo },
  { href: "/daily", label: "รายวัน", icon: Sun },
  { href: "/team", label: "ภาพรวม", icon: UserCheck },
  { href: "/members", label: "สมาชิก", icon: Users },
];

/** ปุ่มทางลัดแบบแอป: ไอคอนในกล่องสี่เหลี่ยมมน ชื่อใต้ไอคอน */
export function HomeShortcuts() {
  return (
    <nav aria-label={STATS.shortcuts} className="grid grid-cols-5 gap-2 rounded-2xl border border-line bg-surface p-3 sm:gap-4 sm:p-4">
      {SHORTCUTS.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className="group flex min-w-0 flex-col items-center gap-1.5 rounded-xl py-1 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-brand text-on-brand transition-transform group-hover:-translate-y-0.5 sm:size-14">
            <Icon aria-hidden="true" className="size-6" />
          </span>
          <span className="w-full truncate text-xs font-semibold sm:text-sm">{label}</span>
        </Link>
      ))}
    </nav>
  );
}
