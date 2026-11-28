import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { markAllRead } from "@/app/work/actions";
import { ActionForm } from "@/components/form-ui";
import { secondaryButtonClass } from "@/components/ui-classes";
import { Paper } from "@/components/paper";
import { groupClass } from "@/components/team-ui";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "แจ้งเตือน | Calender" };

export default function NotificationsPage() {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <h1 className="text-[30px] font-bold leading-[44px]">แจ้งเตือน</h1>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-subtle" />}>
          <List />
        </Suspense>
      </div>
    </Paper>
  );
}

const when = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(iso));

async function List() {
  if (!AUTH_ENABLED) redirect("/login");
  const user = await requireProfile("/notifications");
  const { data, error } = await (await createClient())
    .from("notifications")
    .select("id, body, count, read_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("โหลดแจ้งเตือนไม่สำเร็จ");

  if (!data.length) {
    return (
      <p className="text-sm text-ink-2">
        ยังไม่มีแจ้งเตือน เปิดการแจ้งเตือนบนเครื่องได้ที่ <Link href="/settings" className="font-semibold text-brand underline">ตั้งค่า</Link>
      </p>
    );
  }
  return (
    <>
      {data.some((n) => !n.read_at) ? (
        <ActionForm action={markAllRead}>
          <button type="submit" className={secondaryButtonClass}>อ่านทั้งหมด</button>
        </ActionForm>
      ) : null}
      <ul className={groupClass}>
        {data.map((n) => (
          <li key={n.id}>
            <Link
              href={`/notifications/${n.id}`}
              prefetch={false}
              className={`flex gap-3 px-4 py-3 hover:bg-brand-soft ${n.read_at ? "bg-surface text-ink-2" : "bg-pending-soft"}`}
            >
              <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${n.read_at ? "" : "bg-brand"}`} />
              <span className="min-w-0 flex-1">
                <span className={`block break-words text-[15px] ${n.read_at ? "" : "font-semibold text-ink"}`}>
                  {n.body}
                  {n.count > 1 ? <span className="text-[13px] font-normal text-ink-2"> (+{n.count - 1})</span> : null}
                </span>
                <span className="text-[12px] text-ink-2">{when(n.created_at)}{n.read_at ? "" : " · ยังไม่อ่าน"}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
