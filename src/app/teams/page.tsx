import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { acceptInvitation, createTeam } from "@/app/teams/actions";
import { ActionForm, buttonClass, inputClass } from "@/components/form-ui";
import { Paper } from "@/components/paper";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { getCurrentUser } from "@/lib/auth";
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
  await getCurrentUser();
  const supabase = await createClient();
  const [teams, invitations] = await Promise.all([
    supabase.from("teams").select("id, name").order("created_at"),
    supabase.rpc("my_invitations"),
  ]);
  if (teams.error || invitations.error) throw new Error("โหลดรายการทีมไม่สำเร็จ");
  const invites = invitations.data as { id: string; team_name: string }[];

  return (
    <>
      {invites.length ? (
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>คำเชิญ</h2>
          <div className={groupClass}>
            {invites.map((invite) => (
              <div key={invite.id} className={rowClass}>
                <ActionForm action={acceptInvitation} className="flex items-center justify-between gap-3">
                  <span className="text-[15px] font-semibold">{invite.team_name}</span>
                  <input type="hidden" name="id" value={invite.id} />
                  <button type="submit" className={buttonClass}>เข้าร่วม</button>
                </ActionForm>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {teams.data.length ? (
        <ul className={groupClass}>
          {teams.data.map((team) => (
            <li key={team.id}>
              <Link href={`/teams/${team.id}`} className={`${rowClass} flex items-center gap-3 hover:bg-brand-soft`}>
                <Avatar name={team.name} seed={team.id} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{team.name}</span>
                <Image src="/figma/chevron-right.svg" alt="" width={18} height={18} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-ink-2">ยังไม่มีทีม สร้างทีมใหม่ หรือขอให้เพื่อนเชิญอีเมลของคุณ</p>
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
