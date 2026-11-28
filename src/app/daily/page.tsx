import Link from "next/link";
import { submitDaily } from "@/app/work/actions";
import { ActionForm } from "@/components/form-ui";
import { buttonClass, inputClass } from "@/components/ui-classes";
import { NeedProject, TodayLabel, WorkShell } from "@/components/work/work-shell";
import { createClient } from "@/lib/supabase/server";
import { addDaysKey, bkkDay, todayKey } from "@/lib/work";
import { loadWork } from "@/lib/work-data";

export const metadata = { title: "อัปเดตประจำวัน | Calender" };


export default function DailyPage(props: PageProps<"/daily">) {
  return (
    <WorkShell title="อัปเดตวันนี้" subtitle={<TodayLabel />}>
      <Daily searchParams={props.searchParams} />
    </WorkShell>
  );
}

const card = "flex flex-col gap-2 rounded-2xl bg-surface p-4";
const label = "flex flex-col gap-2 text-[15px] font-semibold";

async function Daily({ searchParams }: { searchParams: PageProps<"/daily">["searchParams"] }) {
  const { team: wanted } = await searchParams;
  const { user, teams, tasks } = await loadWork("/daily");
  if (!teams.length) return <NeedProject />;
  const team = teams.find((t) => t.id === wanted) ?? teams[0];
  const today = todayKey();
  const yesterday = addDaysKey(today, -1);

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("daily_updates")
    .select("yesterday, today, blockers, away")
    .eq("team_id", team.id)
    .eq("user_id", user.id)
    .eq("date", today)
    .maybeSingle();

  // เติมให้ล่วงหน้า: เมื่อวาน = งานที่ปิดเมื่อวาน, วันนี้ = งานที่ถึงกำหนดวันนี้หรือกำลังทำ
  const mine = tasks.filter((t) => t.owner_id === user.id);
  const lines = (list: typeof mine) => list.map((t) => `• ${t.title}`).join("\n");
  const doneYesterday = lines(mine.filter((t) => t.status === "done" && t.completed_at && bkkDay(t.completed_at) === yesterday));
  const plannedToday = lines(
    mine.filter((t) => t.status !== "done" && t.status !== "pending" && (t.status === "doing" || t.due_date === today || (t.due_date && t.due_date < today))),
  );

  return (
    <>
      {teams.length > 1 ? (
        <nav className="flex flex-wrap gap-2" aria-label="เลือกทีม">
          {teams.map((t) => (
            <Link key={t.id} href={`/daily?team=${t.id}`} className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${t.id === team.id ? "bg-brand text-white" : "bg-surface text-ink-2"}`}>
              {t.name}
            </Link>
          ))}
        </nav>
      ) : null}
      {existing ? <p className="text-[13px] text-done">ส่งแล้ววันนี้ แก้แล้วกดส่งใหม่ได้</p> : null}

      <ActionForm key={team.id} action={submitDaily} className="flex flex-col gap-3.5">
        <input type="hidden" name="teamId" value={team.id} />
        <label className={`${card} flex-row items-center justify-between`}>
          <span className="text-[15px] font-semibold">วันนี้ไม่อยู่ / ลา</span>
          <input type="checkbox" name="away" defaultChecked={existing?.away ?? false} className="size-6 accent-brand" />
        </label>
        <label className={`${card} ${label}`}>
          <span className="flex justify-between">เมื่อวานทำอะไร <span className="text-[12px] font-normal text-ink-2">เติมจากงานให้แล้ว</span></span>
          <textarea name="yesterday" rows={3} maxLength={2000} defaultValue={existing?.yesterday ?? doneYesterday} className={`${inputClass} !rounded-[12px] py-2`} />
        </label>
        <label className={`${card} ${label}`}>
          <span className="flex justify-between">วันนี้จะทำอะไร <span className="text-[12px] font-normal text-ink-2">จากงานที่ถึงกำหนด</span></span>
          <textarea name="today" rows={3} maxLength={2000} defaultValue={existing?.today ?? plannedToday} className={`${inputClass} !rounded-[12px] py-2`} />
        </label>
        <label className={`${card} ${label}`}>
          ติดขัดอะไรไหม
          <input name="blockers" maxLength={1000} defaultValue={existing?.blockers ?? ""} placeholder="เช่น ขอข้อมูลยอดขายจากฝ่ายบัญชี" className={inputClass} />
          <span className="text-[13px] font-normal text-ink-2">ถ้าใส่ จะขึ้นเป็น “ต้องการความช่วยเหลือ” ให้ทีมเห็น</span>
        </label>
        <button type="submit" className={`${buttonClass} min-h-[52px]`}>ส่งอัปเดต</button>
      </ActionForm>
    </>
  );
}
