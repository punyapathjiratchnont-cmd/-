import { redirect } from "next/navigation";
import { Suspense } from "react";
import { saveProfile } from "@/app/welcome/actions";
import { Paper } from "@/components/paper";
import { AVATAR_COLORS } from "@/components/team-ui";
import { ZForm } from "@/components/zform";
import { getCurrentUser } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { ACTION, AVATAR, FIELD, PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.welcome.title} | Calender` };

export default function WelcomePage(props: PageProps<"/welcome">) {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-sm flex-col gap-[18px]">
        <h1 className="text-[30px] font-bold leading-[44px]">{PAGE.welcome.title}</h1>
        <p className="text-sm text-ink-2">{PAGE.welcome.lead}</p>
        <Suspense fallback={<div className="h-48 animate-pulse rounded-2xl bg-subtle" />}>
          <ProfileForm searchParams={props.searchParams} />
        </Suspense>
      </div>
    </Paper>
  );
}

async function ProfileForm({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  if (!AUTH_ENABLED) redirect("/login");
  const { next } = await searchParams;
  const user = await getCurrentUser();
  const { data } = await (await createClient()).from("profiles").select("display_name, avatar_color").eq("id", user.id).single();

  return (
    <ZForm
      schema="profile"
      action={saveProfile}
      hidden={{ next: safePath(next) }}
      defaults={{ name: data?.display_name ?? "", color: data?.avatar_color ?? "brand" }}
      fields={[
        { name: "name", label: FIELD.displayName, maxLength: 80 },
        {
          name: "color",
          label: FIELD.avatarColor,
          type: "radio",
          options: Object.entries(AVATAR_COLORS).map(([value, { tone }]) => ({ value, label: AVATAR[value as keyof typeof AVATAR], className: tone })),
        },
      ]}
      submit={ACTION.save}
    />
  );
}
