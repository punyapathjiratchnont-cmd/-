import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import {
  cancelInvitation,
  createProject,
  deleteTeam,
  inviteMember,
  removeMember,
  setAdmin,
  setProjectArchived,
} from "@/app/teams/actions";
import { ActionForm, buttonClass, dangerButtonClass, inputClass, secondaryButtonClass } from "@/components/form-ui";
import { Paper } from "@/components/paper";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { getCurrentUser } from "@/lib/auth";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "ทีม | Calender" };

export default function TeamPage(props: PageProps<"/teams/[teamId]">) {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <Link href="/teams" className="text-[13px] text-ink-2 hover:text-brand">← ทีมทั้งหมด</Link>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-subtle" />}>
          <Team params={props.params} />
        </Suspense>
      </div>
    </Paper>
  );
}

type Member = { id: string; user_id: string; is_admin: boolean; profiles: { display_name: string } | null };

const row = `flex flex-wrap items-center justify-between gap-3`;
const small = `${secondaryButtonClass} !min-h-9 !px-3 !text-[13px]`;

async function Team({ params }: { params: PageProps<"/teams/[teamId]">["params"] }) {
  if (!AUTH_ENABLED) redirect("/login");
  const { teamId } = await params;
  const user = await getCurrentUser();
  const supabase = await createClient();

  // ไม่ใช่สมาชิก = RLS คืนค่าว่าง = ไม่พบหน้า
  const team = await supabase.from("teams").select("id, name").eq("id", teamId).maybeSingle();
  if (!team.data) notFound();

  const [projects, members, invitations] = await Promise.all([
    supabase.from("projects").select("id, name, archived").eq("team_id", teamId).order("created_at"),
    supabase
      .from("team_members")
      .select("id, user_id, is_admin, profiles(display_name)")
      .eq("team_id", teamId)
      .order("created_at"),
    supabase.from("team_invitations").select("id, email").eq("team_id", teamId).order("created_at"),
  ]);
  if (projects.error || members.error || invitations.error) throw new Error("โหลดข้อมูลทีมไม่สำเร็จ");

  const people = members.data as unknown as Member[];
  const isAdmin = people.some((m) => m.user_id === user.id && m.is_admin);

  return (
    <>
      <h1 className="-mt-3 break-words text-[30px] font-bold leading-[44px]">{team.data.name}</h1>

      <section className="flex flex-col gap-3">
        <h2 className={sectionTitleClass}>โปรเจกต์</h2>
        {projects.data.length === 0 ? <p className="text-[13px] text-ink-2">ยังไม่มีโปรเจกต์</p> : null}
        <div className={groupClass}>
          {projects.data.map((project) => (
            <div key={project.id} className={rowClass}>
              <ActionForm action={setProjectArchived} className={row}>
                <span className={`text-[15px] font-semibold ${project.archived ? "text-ink-3 line-through" : ""}`}>{project.name}</span>
                <input type="hidden" name="id" value={project.id} />
                <input type="hidden" name="archived" value={String(!project.archived)} />
                <button type="submit" className={small}>{project.archived ? "นำกลับมา" : "เก็บเข้าคลัง"}</button>
              </ActionForm>
            </div>
          ))}
        </div>
        <ActionForm action={createProject} className="flex flex-col gap-2 sm:flex-row">
          <input type="hidden" name="teamId" value={teamId} />
          <input name="name" required maxLength={80} aria-label="ชื่อโปรเจกต์" placeholder="ชื่อโปรเจกต์" className={inputClass} />
          <button type="submit" className={`${buttonClass} shrink-0`}>เพิ่มโปรเจกต์</button>
        </ActionForm>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className={sectionTitleClass}>สมาชิก</h2>
        <div className={groupClass}>
          {people.map((member) => {
            const me = member.user_id === user.id;
            const name = member.profiles?.display_name ?? "สมาชิก";
            return (
              <div key={member.id} className={`${rowClass} flex flex-wrap items-center gap-3`}>
                <Avatar name={name} seed={member.user_id} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{name}{me ? " (ฉัน)" : ""}</p>
                  <p className="text-[13px] text-ink-2">{member.is_admin ? "ผู้ดูแล" : "สมาชิก"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {isAdmin ? (
                    <ActionForm action={setAdmin}>
                      <input type="hidden" name="id" value={member.id} />
                      <input type="hidden" name="isAdmin" value={String(!member.is_admin)} />
                      <button type="submit" className={small}>{member.is_admin ? "ถอดผู้ดูแล" : "ตั้งเป็นผู้ดูแล"}</button>
                    </ActionForm>
                  ) : null}
                  {isAdmin || me ? (
                    <ActionForm action={removeMember} confirm={me ? "ออกจากทีมนี้?" : `เอา ${name} ออกจากทีม?`}>
                      <input type="hidden" name="teamId" value={teamId} />
                      <input type="hidden" name="userId" value={member.user_id} />
                      <button type="submit" className={`${small} !text-danger`}>{me ? "ออกจากทีม" : "เอาออก"}</button>
                    </ActionForm>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {isAdmin ? (
        <section className="flex flex-col gap-3">
          <h2 className={sectionTitleClass}>เชิญเพื่อน</h2>
          <div className={groupClass}>
            {invitations.data.map((invite) => (
              <div key={invite.id} className={rowClass}>
                <ActionForm action={cancelInvitation} className={row}>
                  <span className="break-all text-[15px]">{invite.email} <span className="text-[13px] text-pending">รอเข้าร่วม</span></span>
                  <input type="hidden" name="id" value={invite.id} />
                  <button type="submit" className={small}>ยกเลิก</button>
                </ActionForm>
              </div>
            ))}
          </div>
          <ActionForm action={inviteMember} className="flex flex-col gap-2 sm:flex-row">
            <input type="hidden" name="teamId" value={teamId} />
            <input type="email" name="email" required aria-label="อีเมลเพื่อน" placeholder="อีเมลเพื่อน" className={inputClass} />
            <button type="submit" className={`${buttonClass} shrink-0`}>เชิญ</button>
          </ActionForm>
          <ActionForm action={deleteTeam} confirm={`ลบทีม "${team.data.name}" และข้อมูลทั้งหมด? กู้คืนไม่ได้`}>
            <input type="hidden" name="teamId" value={teamId} />
            <button type="submit" className={`${dangerButtonClass} mt-6`}>ลบทีม</button>
          </ActionForm>
        </section>
      ) : null}
    </>
  );
}
