import { Suspense } from "react";
import { MembersGrid, type TeamMemberItem } from "@/components/members-grid";
import type { CardDetails } from "@/components/member-card";
import { ProfileLauncher } from "@/components/profile-launcher";
import { DuckLoading } from "@/components/duck-loading";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { FORMER } from "@/lib/th";
import { todayKey } from "@/lib/work";

export const metadata = { title: "สมาชิกในทีม | Calender" };

type DetailRow = CardDetails & {
  photo_path?: string | null;
  life_goal?: string | null;
};

async function MembersContent() {
  if (!AUTH_ENABLED) return null;
  const user = await requireProfile("/members");
  const supabase = await createClient();

  // หาทีมที่ผู้ใช้สังกัด (ระบบนี้มีทีมเดียว)
  const { data: myMembership } = await supabase
    .from("team_members")
    .select("team_id, teams(name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const teamId = myMembership?.team_id ?? null;
  const teamField = myMembership?.teams as { name?: string } | { name?: string }[] | null | undefined;
  const teamName = Array.isArray(teamField) ? (teamField[0]?.name ?? null) : (teamField?.name ?? null);

  // ดึงสมาชิกทั้งหมดในทีม (หรือเฉพาะตัวผู้ใช้เองหากยังไม่ได้เข้าทีม)
  const memberIds = new Set<string>([user.id]);
  const joinedMap = new Map<string, string>();
  const nameMap = new Map<string, string>();

  if (teamId) {
    const { data: rows } = await supabase
      .from("team_members")
      .select("user_id, created_at, profiles(display_name)")
      .eq("team_id", teamId)
      .order("created_at", { ascending: true });

    for (const row of rows ?? []) {
      memberIds.add(row.user_id);
      joinedMap.set(row.user_id, row.created_at);
      const prof = row.profiles as { display_name?: string } | { display_name?: string }[] | null;
      const displayName = Array.isArray(prof) ? prof[0]?.display_name : prof?.display_name;
      if (displayName) nameMap.set(row.user_id, displayName);
    }
  }

  const ids = [...memberIds];
  const [profilesRes, detailsRes] = await Promise.all([
    supabase.from("profiles").select("id, display_name").in("id", ids),
    supabase.from("profile_details").select("*").in("user_id", ids),
  ]);

  for (const p of profilesRes.data ?? []) {
    if (p.display_name) nameMap.set(p.id, p.display_name);
  }

  // งานที่ถืออยู่ (ยังไม่เสร็จ) + อัปเดตประจำวันวันนี้ของแต่ละคน
  const today = todayKey();
  const [heldTasks, dailyRes] = teamId
    ? await Promise.all([
        supabase
          .from("tasks")
          .select("id, owner_id, task_participants(user_id), projects!inner(team_id)")
          .eq("projects.team_id", teamId)
          .is("deleted_at", null)
          .neq("status", "done"),
        supabase
          .from("daily_updates")
          .select("user_id, yesterday, today, blockers, away")
          .eq("team_id", teamId)
          .eq("date", today),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];

  if (heldTasks.error) console.error("[members:tasks]", heldTasks.error.code, heldTasks.error.message);
  if (dailyRes.error) console.error("[members:daily]", dailyRes.error.code, dailyRes.error.message);

  const openCount = new Map<string, number>();
  for (const r of (heldTasks.data ?? []) as { id: string; owner_id: string | null; task_participants: { user_id: string }[] }[]) {
    const holders = new Set<string>();
    if (r.owner_id) holders.add(r.owner_id);
    for (const p of r.task_participants ?? []) holders.add(p.user_id);
    for (const uid of holders) openCount.set(uid, (openCount.get(uid) ?? 0) + 1);
  }
  type DailyRow = { user_id: string; yesterday: string; today: string; blockers: string; away: boolean };
  const dailyMap = new Map<string, DailyRow>();
  for (const d of (dailyRes.data ?? []) as DailyRow[]) {
    dailyMap.set(d.user_id, d);
  }

  const detailMap = new Map<string, DetailRow>();
  for (const d of (detailsRes.data ?? []) as DetailRow[]) {
    detailMap.set(d.user_id, d);
  }

  // สร้าง signed URL สำหรับรูปบัตรของสมาชิกทุกคนในครั้งเดียว (ไม่ยิง N+1)
  const photoPaths = ids
    .map((id) => ({ id, path: detailMap.get(id)?.photo_path }))
    .filter((x): x is { id: string; path: string } => Boolean(x.path));
  const photoMap = new Map<string, string | undefined>();
  if (photoPaths.length > 0) {
    const signed = await supabase.storage.from("id-photos").createSignedUrls(
      photoPaths.map((x) => x.path),
      3600,
    );
    photoPaths.forEach((x, i) => {
      const url = signed.data?.[i]?.signedUrl;
      if (url) photoMap.set(x.id, url);
    });
  }

  // เรียงเอา "คุณ" ขึ้นก่อน แล้วตามด้วยลำดับการเข้าทีม
  const sortedIds = [...ids].sort((a, b) => {
    if (a === user.id) return -1;
    if (b === user.id) return 1;
    return (joinedMap.get(a) ?? "").localeCompare(joinedMap.get(b) ?? "");
  });

  const members: TeamMemberItem[] = sortedIds.map((id) => {
    const d = detailMap.get(id);
    const u = dailyMap.get(id);
    return {
      id,
      name: nameMap.get(id) ?? FORMER,
      openTasks: openCount.get(id) ?? 0,
      isMe: id === user.id,
      joinedAt: joinedMap.get(id) ?? "",
      photoUrl: photoMap.get(id),
      lifeGoal: d?.life_goal ?? null,
      dailyUpdate: u
        ? {
            yesterday: u.yesterday,
            today: u.today,
            blockers: u.blockers,
            away: u.away,
          }
        : null,
      card: d
        ? {
            user_id: d.user_id,
            birth_date: d.birth_date,
            gender: d.gender,
            phone: d.phone,
            school: d.school,
            email: d.email ?? null,
            card_color: d.card_color ?? "green",
          }
        : null,
    };
  });

  const myDetails = detailMap.get(user.id);
  const myPhoto = photoMap.get(user.id);

  return (
    <>
      <ProfileLauncher
        userId={user.id}
        email={user.email}
        photoUrl={myPhoto}
        initialLifeGoal={myDetails?.life_goal ?? ""}
        defaults={{
          name: nameMap.get(user.id) ?? "",
          birthDate: myDetails?.birth_date ?? "",
          gender: myDetails?.gender ?? "",
          phone: myDetails?.phone ?? "",
          school: myDetails?.school ?? "",
          photo: myPhoto ? "yes" : "",
          cardColor: myDetails?.card_color ?? "green",
        }}
      />
      <MembersGrid teamName={teamName} members={members} />
    </>
  );
}

export default function MembersPage() {
  return (
    <main className="relative min-h-dvh w-full bg-app px-3 py-5 sm:px-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <header className="min-h-12 pr-32">
          <h1 className="text-2xl font-bold">สมาชิกในทีม</h1>
          <p className="text-sm text-ink-2">ดูรายชื่อ บัตรสมาชิก และเป้าหมายของเพื่อนร่วมทีมทุกคน</p>
        </header>
        <Suspense fallback={<DuckLoading />}>
          <MembersContent />
        </Suspense>
      </div>
    </main>
  );
}
