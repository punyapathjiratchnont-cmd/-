import { connection } from "next/server";
import { Suspense } from "react";
import { firstTeamId, Prefetch } from "@/components/prefetch";
import { ProfileLauncher } from "@/components/profile-launcher";
import { DuckLoading } from "@/components/duck-loading";
import { TeamOverview } from "@/components/team-overview";
import { StalePoolBanner } from "@/components/work/pool-view";
import { NeedProject } from "@/components/work/need-project";
import { TodayLabel } from "@/components/work/work-shell";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "ภาพรวมทีม | Calender" };

async function TeamProfileGate() {
  if (!AUTH_ENABLED) return null;
  const user = await requireProfile("/team");
  const supabase = await createClient();
  const [profile, details] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).single(),
    supabase.from("profile_details").select("*").eq("user_id", user.id).maybeSingle(),
  ]);
  const d = details.data as
    | {
      birth_date?: string;
      gender?: string;
      phone?: string;
      school?: string;
      photo_path?: string;
      card_color?: string;
      life_goal?: string | null;
    }
    | null;

  const photo = d?.photo_path
    ? (await supabase.storage.from("id-photos").createSignedUrl(d.photo_path, 3600)).data?.signedUrl
    : undefined;

  return (
    <ProfileLauncher
      userId={user.id}
      email={user.email}
      photoUrl={photo}
      initialLifeGoal={d?.life_goal ?? ""}
      defaults={{
        name: profile.data?.display_name ?? "",
        birthDate: d?.birth_date ?? "",
        gender: d?.gender ?? "",
        phone: d?.phone ?? "",
        school: d?.school ?? "",
        photo: photo ? "yes" : "",
        cardColor: d?.card_color ?? "green",
      }}
    />
  );
}

async function TeamContent({ searchParams }: { searchParams: PageProps<"/team">["searchParams"] }) {
  // อ่านต่อคำขอ (มีการใช้เวลาปัจจุบันข้างใน) ห้ามคำนวณตอน prerender
  await connection();
  const { team } = await searchParams;
  const teamId = await firstTeamId(typeof team === "string" ? team : undefined);
  if (!teamId) return <NeedProject />;
  return (
    <Prefetch next="/team" needs={[{ kind: "todos" }, { kind: "teamDay", teamId }, { kind: "work" }]}>
      <StalePoolBanner />
      <TeamOverview teamId={teamId} />
    </Prefetch>
  );
}

export default function Page(props: PageProps<"/team">) {
  return (
    <main className="relative min-h-dvh w-full bg-app px-3 py-5 sm:px-6">
      <Suspense fallback={null}>
        <TeamProfileGate />
      </Suspense>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <header className="min-h-12 pr-28">
          <p className="text-xs font-medium text-ink-2">
            <Suspense fallback={null}>
              <TodayLabel />
            </Suspense>
          </p>
          <h1 className="text-2xl font-bold">ภาพรวมทีม</h1>
          <p className="text-sm text-ink-2">
            ติดตามความคืบหน้างานจาก To-do list และอัปเดตประจำวันของทุกคนในทีม
          </p>
        </header>
        <Suspense fallback={<DuckLoading />}>
          <TeamContent searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
