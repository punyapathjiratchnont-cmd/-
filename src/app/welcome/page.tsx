import { DuckLoading } from "@/components/duck-loading";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { WelcomeFlow } from "@/components/welcome-flow";
import { getCurrentUser } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.welcome.title} | Calender` };

export default function WelcomePage(props: PageProps<"/welcome">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full flex-1 flex-col items-center justify-center px-4 py-8">
      <Suspense fallback={<DuckLoading />}>
        <Card searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Card({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  if (!AUTH_ENABLED) redirect("/login");
  const { next } = await searchParams;
  const user = await getCurrentUser();
  const supabase = await createClient();
  const [profile, details] = await Promise.all([
    supabase.from("profiles").select("display_name, avatar_color, onboarded_at").eq("id", user.id).single(),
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
    <WelcomeFlow
      userId={user.id}
      email={user.email}
      next={safePath(next)}
      photoUrl={photo}
      hasCard={Boolean(d?.photo_path)}
      isOnboarded={Boolean(profile.data?.onboarded_at)}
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
