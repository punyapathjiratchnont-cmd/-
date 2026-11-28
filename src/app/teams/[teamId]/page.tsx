import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import {
  createInviteLink,
  createProject,
  deleteInviteLink,
  deleteTeam,
  removeMember,
  setAdmin,
  setDailyTime,
  setProjectArchived,
} from "@/app/teams/actions";
import { CopyLink } from "@/components/copy-link";
import { MemberCard, type CardDetails } from "@/components/member-card";
import { Paper } from "@/components/paper";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { ActionButton, ZForm } from "@/components/zform";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { ACTION, CARD, ERR, FIELD, PAGE, SECTION, TEXT } from "@/lib/th";

export const metadata = { title: `${PAGE.teams.title} | Calender` };

export default function TeamPage(props: PageProps<"/teams/[teamId]">) {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <Link href="/teams" className="text-[13px] text-ink-2 hover:text-brand">{PAGE.teams.allTeams}</Link>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-subtle" />}>
          <Team params={props.params} />
        </Suspense>
      </div>
    </Paper>
  );
}

type Member = { id: string; user_id: string; is_admin: boolean; profiles: { display_name: string; avatar_color: string } | null };

const row = "flex flex-wrap items-center justify-between gap-3";

async function Team({ params }: { params: PageProps<"/teams/[teamId]">["params"] }) {
  if (!AUTH_ENABLED) redirect("/login");
  const { teamId } = await params;
  const user = await requireProfile(`/teams/${teamId}`);
  const supabase = await createClient();

  // ไม่ใช่สมาชิก = RLS คืนค่าว่าง = ไม่พบหน้า
  const team = await supabase.from("teams").select("id, name, daily_time").eq("id", teamId).maybeSingle();
  if (!team.data) notFound();

  const [projects, members, links] = await Promise.all([
    supabase.from("projects").select("id, name, archived").eq("team_id", teamId).order("created_at"),
    supabase.from("team_members").select("id, user_id, is_admin, profiles(display_name, avatar_color)").eq("team_id", teamId).order("created_at"),
    supabase
      .from("team_invite_links")
      .select("id, token, expires_at, uses, max_uses")
      .eq("team_id", teamId)
      .gt("expires_at", new Date().toISOString())
      .order("created_at"),
  ]);
  if (projects.error || members.error || links.error) throw new Error(ERR.load);

  const people = members.data as unknown as Member[];
  const isAdmin = people.some((m) => m.user_id === user.id && m.is_admin);

  // บัตรสมาชิกของคนในทีม (RLS ให้อ่านได้เฉพาะคนทีมเดียวกัน) — ดึงไม่ได้ก็ยังจัดการทีมได้ตามปกติ
  const cards = await supabase
    .from("profile_details")
    .select("user_id, birth_date, gender, phone, school, email, card_color")
    .in("user_id", people.map((m) => m.user_id));
  if (cards.error) console.error("member cards", cards.error);
  const cardOf = new Map(((cards.data ?? []) as CardDetails[]).map((c) => [c.user_id, c]));
  const signed = cardOf.size
    ? await supabase.storage.from("id-photos").createSignedUrls([...cardOf.keys()].map((id) => `${id}/photo.jpg`), 3600)
    : null;
  const photoOf = new Map((signed?.data ?? []).filter((p) => p.signedUrl).map((p) => [p.path?.split("/")[0], p.signedUrl]));
  const head = await headers();
  const base = `${head.get("x-forwarded-proto") ?? "http"}://${head.get("host")}`;
  const day = (iso: string) => new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" }).format(new Date(iso));

  return (
    <>
      <h1 className="-mt-3 break-words text-[30px] font-bold leading-[44px]">{team.data.name}</h1>

      <section className="flex flex-col gap-3">
        <h2 className={sectionTitleClass}>{SECTION.projects}</h2>
        {projects.data.length === 0 ? <p className="text-[13px] text-ink-2">{TEXT.noProjects}</p> : null}
        <div className={groupClass}>
          {projects.data.map((project) => (
            <div key={project.id} className={`${rowClass} ${row}`}>
              <span className={`text-[15px] font-semibold ${project.archived ? "text-ink-3 line-through" : ""}`}>{project.name}</span>
              <ActionButton action={setProjectArchived} values={{ id: project.id, archived: String(!project.archived) }} variant="secondary" size="sm">
                {project.archived ? ACTION.unarchive : ACTION.archive}
              </ActionButton>
            </div>
          ))}
        </div>
        <ZForm
          schema="createProject"
          action={createProject}
          hidden={{ teamId }}
          layout="inline"
          reset
          fields={[{ name: "name", label: FIELD.projectName, placeholder: FIELD.projectName, hideLabel: true, maxLength: 80 }]}
          submit={ACTION.addProject}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className={sectionTitleClass}>{SECTION.teamMembers}</h2>
        <div className={groupClass}>
          {people.map((member) => {
            const me = member.user_id === user.id;
            const name = member.profiles?.display_name ?? TEXT.member;
            const card = cardOf.get(member.user_id);
            return (
              <div key={member.id} className={`${rowClass} flex flex-wrap items-center gap-3`}>
                <Avatar name={name} color={member.profiles?.avatar_color} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{name}{me ? TEXT.you : ""}</p>
                  <p className="text-[13px] text-ink-2">{member.is_admin ? TEXT.admin : TEXT.member}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {isAdmin ? (
                    <ActionButton action={setAdmin} values={{ id: member.id, isAdmin: String(!member.is_admin) }} variant="secondary" size="sm">
                      {member.is_admin ? ACTION.removeAdmin : ACTION.makeAdmin}
                    </ActionButton>
                  ) : null}
                  {isAdmin || me ? (
                    <ActionButton
                      action={removeMember}
                      values={{ teamId, userId: member.user_id }}
                      variant="secondary"
                      size="sm"
                      className="text-destructive"
                      confirm={me ? TEXT.confirmLeave : TEXT.confirmRemove(name)}
                    >
                      {me ? ACTION.leaveTeam : ACTION.removeMember}
                    </ActionButton>
                  ) : null}
                </div>
                {card ? (
                  <details className="w-full">
                    <summary className="cursor-pointer text-[13px] font-semibold text-brand">{CARD.view}</summary>
                    <div className="mt-2">
                      <MemberCard name={name} card={card} photoUrl={photoOf.get(member.user_id) ?? undefined} />
                    </div>
                  </details>
                ) : cards.error ? null : (
                  <p className="w-full text-[13px] text-ink-3">{CARD.noCard}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className={sectionTitleClass}>{SECTION.invite}</h2>
        <p className="text-[13px] text-ink-2">{TEXT.inviteHint}</p>
        <div className={groupClass}>
          {links.data.map((link) => (
            <div key={link.id} className={`${rowClass} flex flex-col gap-2`}>
              <CopyLink base={base} path={`/join/${link.token}`} />
              <div className={row}>
                <span className="text-[13px] text-ink-2">{TEXT.linkInfo(day(link.expires_at), link.uses, link.max_uses)}</span>
                <ActionButton action={deleteInviteLink} values={{ id: link.id }} variant="secondary" size="sm" className="text-destructive">
                  {ACTION.deleteLink}
                </ActionButton>
              </div>
            </div>
          ))}
        </div>
        <ActionButton action={createInviteLink} values={{ teamId }} className="w-full">{ACTION.createLink}</ActionButton>
        {isAdmin ? (
          <ZForm
            schema="dailyTime"
            action={setDailyTime}
            hidden={{ teamId }}
            layout="inline"
            className="mt-4 sm:items-end"
            defaults={{ dailyTime: team.data.daily_time.slice(0, 5) }}
            fields={[{ name: "dailyTime", label: FIELD.dailyTime, type: "time" }]}
            submit={ACTION.save}
          />
        ) : null}
        {isAdmin ? (
          <ActionButton
            action={deleteTeam}
            values={{ teamId }}
            variant="secondary"
            className="mt-6 self-start text-destructive"
            confirm={TEXT.confirmDeleteTeam(team.data.name)}
          >
            {ACTION.deleteTeam}
          </ActionButton>
        ) : null}
      </section>
    </>
  );
}
