"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AtSign, Bell, CalendarClock, CalendarDays, CheckCheck, ClipboardCheck, Info, Settings, UserMinus, UserPlus, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { browserDb } from "@/hooks/use-work";
import { fetchAlerts, markAlertsRead, type Alert, type AlertKind, type MonthSummary } from "@/lib/alerts";
import { qk } from "@/lib/queries";
import { ALERT } from "@/lib/th";
import { showToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const KEY = ["alerts"];

const LOOK: Record<AlertKind, { icon: LucideIcon; tone: string }> = {
  given: { icon: UserPlus, tone: "bg-brand-soft text-brand" },
  central: { icon: Users, tone: "bg-brand-soft text-brand" },
  calendar: { icon: CalendarDays, tone: "bg-subtle text-ink-2" },
  today: { icon: CalendarClock, tone: "bg-danger-soft text-danger" },
  review: { icon: ClipboardCheck, tone: "bg-done-soft text-done" },
  talk: { icon: AtSign, tone: "bg-pending-soft text-pending" },
  left: { icon: UserMinus, tone: "bg-subtle text-ink-2" },
  other: { icon: Info, tone: "bg-subtle text-ink-2" },
};

function SummaryList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm font-semibold text-ink-2">{title}</p>
      <ul className="flex flex-col gap-1.5">
        {items.map((item, i) => (
          <li key={`${i}-${item}`} className="break-words rounded-xl bg-subtle px-3 py-2 text-[15px] font-medium">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** เด้งครั้งเดียวต่อเดือนต่อเครื่อง เมื่อเปิดแอปครั้งแรกของเดือนนั้น */
function MonthPopup({ me, summary }: { me: string; summary: MonthSummary }) {
  const [seen, setSeen] = useLocalStorage(`calender:month-seen:${me}`);
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || seen === summary.month) return null;
  const close = () => {
    setDismissed(true);
    setSeen(summary.month);
  };
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto text-ink">
        <DialogHeader>
          <DialogTitle>{ALERT.monthTitle(summary.label)}</DialogTitle>
          <DialogDescription>{ALERT.monthIntro}</DialogDescription>
        </DialogHeader>
        {summary.plans.length ? <SummaryList title={ALERT.plans} items={summary.plans} /> : <p className="text-[15px] text-ink-2">{ALERT.noPlans}</p>}
        <SummaryList title={ALERT.points} items={summary.points} />
        <Button type="button" className="min-h-11" onClick={close}>
          {ALERT.ok}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/** กระดิ่ง (M15): ตัวเลขค้างอ่านจากฐานข้อมูล แตะรายการ = อ่านแล้ว + เปิดหน้านั้น */
export function NotificationBell() {
  const qc = useQueryClient();
  const router = useRouter();
  const { data } = useQuery({ queryKey: KEY, queryFn: () => fetchAlerts(browserDb()), refetchInterval: 60_000 });
  const [open, setOpen] = useState(false);
  const me = data?.me ?? "";
  const alerts = data?.alerts ?? [];
  const unread = data?.unread ?? 0;

  // อ่านแล้วบนจอทันที ถ้าบันทึกไม่สำเร็จให้ย้อนกลับพร้อมลองใหม่
  const markRead = async (ids?: string[]) => {
    const before = qc.getQueryData(KEY);
    qc.setQueryData<typeof data>(KEY, (d) =>
      d
        ? {
            ...d,
            unread: ids ? Math.max(0, d.unread - d.alerts.filter((a) => a.unread && ids.includes(a.id)).length) : 0,
            alerts: d.alerts.map((a) => (!ids || ids.includes(a.id) ? { ...a, unread: false } : a)),
          }
        : d,
    );
    const error = await markAlertsRead(browserDb(), me, ids);
    if (error) {
      qc.setQueryData(KEY, before);
      showToast({ text: ALERT.markFailed, tone: "error", action: { label: ALERT.retry, run: () => markRead(ids) } });
      return;
    }
    void qc.invalidateQueries({ queryKey: qk.notifications });
    router.refresh(); // ตัวเลขบนไอคอนแอป/แท็บมาจากเซิร์ฟเวอร์
  };

  const openAlert = (a: Alert) => {
    setOpen(false);
    if (a.unread) void markRead([a.id]);
    router.push(a.href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={unread ? `${ALERT.title} (${ALERT.unread(unread)})` : ALERT.title}
        className="fixed top-[max(1.25rem,env(safe-area-inset-top))] right-20 z-30 flex size-12 cursor-pointer items-center justify-center rounded-full border border-line bg-surface shadow-md transition-transform hover:scale-105 active:scale-95"
      >
        <Bell aria-hidden="true" className="size-5" />
        {unread ? (
          <span aria-hidden="true" className="absolute -top-1 -right-1 min-w-5 rounded-full bg-danger px-1 text-center text-[11px] font-bold leading-5 text-surface">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto text-ink">
          <DialogHeader className="text-left">
            <DialogTitle>{ALERT.title}</DialogTitle>
            <DialogDescription>{ALERT.subtitle}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="min-h-11" disabled={!unread} onClick={() => markRead()}>
              <CheckCheck aria-hidden="true" className="size-4" />
              {ALERT.readAll}
            </Button>
            <Button asChild variant="ghost" className="min-h-11">
              <Link href="/settings" onClick={() => setOpen(false)}>
                <Settings aria-hidden="true" className="size-4" />
                {ALERT.settings}
              </Link>
            </Button>
          </div>
          {alerts.length ? (
            <ul className="flex flex-col gap-2">
              {alerts.map((a) => {
                const { icon: Icon, tone } = LOOK[a.kind];
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => openAlert(a)}
                      className={cn("flex w-full cursor-pointer gap-3 rounded-xl border p-3 text-left hover:border-brand", a.unread ? "border-brand bg-brand-soft" : "border-line")}
                    >
                      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", tone)}>
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-[15px] font-semibold">
                          {a.unread ? <span className="sr-only">{ALERT.newItem} </span> : null}
                          {a.title}
                        </span>
                        {a.lines.map((line, i) => (
                          <span key={i} className="line-clamp-2 break-words text-sm text-ink-2">
                            {line}
                          </span>
                        ))}
                        <span className="mt-0.5 block text-sm text-ink-3">
                          {new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(a.at)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[15px] text-ink-2">{ALERT.empty}</p>
          )}
        </DialogContent>
      </Dialog>

      {data?.summary ? <MonthPopup me={me} summary={data.summary} /> : null}
    </>
  );
}
