import Link from "next/link";
import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import {
  createInviteLink,
  createProject,
  deleteInviteLink,
  deleteTeam,
  setDailyTime,
  removeMember,
  setAdmin,
  setProjectArchived,
} from "@/app/teams/actions";
import { ActionForm } from "@/components/form-ui";
import { buttonClass, dangerButtonClass, inputClass, secondaryButtonClass } from "@/components/ui-classes";
import { Paper } from "@/components/paper";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { requireProfile } from "@/lib/profile";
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

type Member = { id: string; user_id: string; is_admin: boolean; profiles: { display_name: string; avatar_color: string } | null };

const row = `flex flex-wrap items-center justify-between gap-3`;
const small = `${secondaryButtonClass} !min-h-9 !px-3 !text-[13px]`;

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
    supabase
      .from("team_members")
      .select("id, user_id, is_admin, profiles(display_name, avatar_color)")
      .eq("team_id", teamId)
      .order("created_at"),
    supabase
      .from("team_invite_links")
      .select("id, token, expires_at, uses, max_uses")
      .eq("team_id", teamId)
      .gt("expires_at", new Date().toISOString())
      .order("created_at"),
  ]);
  if (projects.error || members.error || links.error) throw new Error("โหลดข้อมูลทีมไม่สำเร็จ");

  const people = members.data as unknown as Member[];
  const isAdmin = people.some((m) => m.user_id === user.id && m.is_admin);

  const head = await headers();
  const base = `${head.get("x-forwarded-proto") ?? "http"}://${head.get("host")}`;
  const day = (iso: string) =>
    new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" }).format(new Date(iso));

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
                <Avatar name={name} color={member.profiles?.avatar_color} />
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

      <section className="flex flex-col gap-3">
        <h2 className={sectionTitleClass}>ชวนเพื่อนเข้าทีม</h2>
        <p className="text-[13px] text-ink-2">ใครมีลิงก์ก็เข้าร่วมได้ ส่งให้เฉพาะคนในทีมนะ</p>
        <div className={groupClass}>
          {links.data.map((link) => (
            <div key={link.id} className={`${rowClass} flex flex-col gap-2`}>
              <CopyLink base={base} path={`/join/${link.token}`} />
              <ActionForm action={deleteInviteLink} className={row}>
                <span className="text-[13px] text-ink-2">
                  ใช้ได้ถึง {day(link.expires_at)} · ใช้ไปแล้ว {link.uses}/{link.max_uses} ครั้ง
                </span>
                <input type="hidden" name="id" value={link.id} />
                <button type="submit" className={`${small} !text-danger`}>ลบลิงก์</button>
              </ActionForm>
            </div>
          ))}
        </div>
        <ActionForm action={createInviteLink}>
          <input type="hidden" name="teamId" value={teamId} />
          <button type="submit" className={`${buttonClass} w-full`}>สร้างลิงก์เชิญ</button>
        </ActionForm>
        {isAdmin ? (
          <ActionForm action={setDailyTime} className="mt-4 flex items-end gap-2">
            <input type="hidden" name="teamId" value={teamId} />
            <label className="flex flex-1 flex-col gap-1 text-[13px] font-medium text-ink-2">
              เวลาเตือนอัปเดตประจำวัน (เวลาไทย)
              <input type="time" name="dailyTime" required defaultValue={team.data.daily_time.slice(0, 5)} className={inputClass} />
            </label>
            <button type="submit" className={`${buttonClass} shrink-0`}>บันทึก</button>
          </ActionForm>
        ) : null}
        {isAdmin ? (
          <ActionForm action={deleteTeam} confirm={`ลบทีม "${team.data.name}" และข้อมูลทั้งหมด? กู้คืนไม่ได้`}>
            <input type="hidden" name="teamId" value={teamId} />
            <button type="submit" className={`${dangerButtonClass} mt-6`}>ลบทีม</button>
          </ActionForm>
        ) : null}
      </section>
    </>
  );
}
