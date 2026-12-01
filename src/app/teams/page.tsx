import { DuckLoading } from "@/components/duck-loading";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createTeam } from "@/app/teams/actions";
import { Paper } from "@/components/paper";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { ZForm } from "@/components/zform";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { ACTION, ERR, FIELD, PAGE, SECTION, TEXT } from "@/lib/th";

export const metadata = { title: `${PAGE.teams.title} | Calender` };

export default function TeamsPage() {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <Link href="/my" className="self-start text-sm font-semibold text-ink-2 hover:text-brand">
          ← กลับหน้าหลัก
        </Link>
        <h1 className="text-[30px] font-bold leading-[44px]">{PAGE.teams.title}</h1>
        <Suspense fallback={<DuckLoading />}>
          <Teams />
        </Suspense>
      </div>
    </Paper>
  );
}

async function Teams() {
  if (!AUTH_ENABLED) redirect("/login");
  await requireProfile("/teams");
  const teams = await (await createClient()).from("teams").select("id, name").order("created_at");
  if (teams.error) throw new Error(ERR.load);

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
        <p className="text-[13px] text-ink-2">{TEXT.noTeams}</p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className={sectionTitleClass}>{SECTION.createTeam}</h2>
        <ZForm
          schema="createTeam"
          action={createTeam}
          layout="inline"
          fields={[{ name: "name", label: FIELD.teamName, placeholder: FIELD.teamName, hideLabel: true, maxLength: 80 }]}
          submit={ACTION.createTeam}
        />
      </section>
    </>
  );
}
