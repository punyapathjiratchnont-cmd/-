import { redirect } from "next/navigation";
import { Suspense } from "react";
import { IdCardForm } from "@/components/id-card-form";
import { Paper } from "@/components/paper";
import { getCurrentUser } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.welcome.title} | Calender` };

export default function WelcomePage(props: PageProps<"/welcome">) {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
        <h1 className="text-center text-[26px] font-bold leading-10">{PAGE.welcome.title}</h1>
        <p className="text-center text-sm text-ink-2">{PAGE.welcome.lead}</p>
        <Suspense fallback={<div className="h-[420px] animate-pulse rounded-3xl bg-subtle" />}>
          <Card searchParams={props.searchParams} />
        </Suspense>
      </div>
    </Paper>
  );
}

async function Card({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  if (!AUTH_ENABLED) redirect("/login");
  const { next } = await searchParams;
  const user = await getCurrentUser();
  const supabase = await createClient();
  const [profile, details] = await Promise.all([
    supabase.from("profiles").select("display_name, avatar_color").eq("id", user.id).single(),
    supabase.from("profile_details").select("birth_date, gender, phone, school, photo_path").eq("user_id", user.id).maybeSingle(),
  ]);
  const photo = details.data?.photo_path
    ? (await supabase.storage.from("id-photos").createSignedUrl(details.data.photo_path, 3600)).data?.signedUrl
    : undefined;

  return (
    <IdCardForm
      userId={user.id}
      email={user.email}
      next={safePath(next)}
      photoUrl={photo}
      defaults={{
        name: profile.data?.display_name ?? "",
        color: profile.data?.avatar_color ?? "brand",
        birthDate: details.data?.birth_date ?? "",
        gender: details.data?.gender ?? "",
        phone: details.data?.phone ?? "",
        school: details.data?.school ?? "",
        photo: photo ? "yes" : "",
      }}
    />
  );
}
