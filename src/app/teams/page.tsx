import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createTeam } from "@/app/teams/actions";
import { ActionForm } from "@/components/form-ui";
import { buttonClass, inputClass } from "@/components/ui-classes";
import { Paper } from "@/components/paper";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "ทีม | Calender" };

export default function TeamsPage() {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <h1 className="text-[30px] font-bold leading-[44px]">ทีมของฉัน</h1>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-subtle" />}>
          <Teams />
        </Suspense>
      </div>
    </Paper>
  );
}

async function Teams() {
  if (!AUTH_ENABLED) redirect("/login");
  await requireProfile("/teams");
  const supabase = await createClient();
  const teams = await supabase.from("teams").select("id, name").order("created_at");
  if (teams.error) throw new Error("โหลดรายการทีมไม่สำเร็จ");

  return (
    <>
      {teams.data.length ? (
        <ul className={groupClass}>
          {teams.data.map((team) => (
            <li key={team.id}>
              <Link href={`/teams/${team.id}`} className={`${rowClass} flex items-center gap-3 hover:bg-brand-soft`}>
                <Avatar name={team.name} color="brand" />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{team.name}</span>
                <Image src="/figma/chevron-right.svg" alt="" width={18} height={18} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-ink-2">ยังไม่มีทีม สร้างทีมใหม่ หรือขอลิงก์เชิญจากเพื่อน</p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className={sectionTitleClass}>สร้างทีมใหม่</h2>
        <ActionForm action={createTeam} className="flex flex-col gap-2 sm:flex-row">
          <input name="name" required maxLength={80} aria-label="ชื่อทีม" placeholder="ชื่อทีม" className={inputClass} />
          <button type="submit" className={`${buttonClass} shrink-0`}>สร้างทีม</button>
        </ActionForm>
      </section>
    </>
  );
}
