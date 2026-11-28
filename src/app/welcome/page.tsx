import { Suspense } from "react";
import { redirect } from "next/navigation";
import { saveProfile } from "@/app/welcome/actions";
import { ActionForm } from "@/components/form-ui";
import { buttonClass, inputClass } from "@/components/ui-classes";
import { Paper } from "@/components/paper";
import { AVATAR_COLORS } from "@/components/team-ui";
import { getCurrentUser } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "ชื่อและสีของคุณ | Calender" };

export default function WelcomePage(props: PageProps<"/welcome">) {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-sm flex-col gap-[18px]">
        <h1 className="text-[30px] font-bold leading-[44px]">ชื่อและสีของคุณ</h1>
        <p className="text-sm text-ink-2">เพื่อนในทีมจะเห็นคุณแบบนี้</p>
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
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("display_name, avatar_color").eq("id", user.id).single();

  return (
    <ActionForm action={saveProfile} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={safePath(next)} />
      <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">
        ชื่อที่แสดง
        <input name="name" required maxLength={80} defaultValue={data?.display_name ?? ""} className={inputClass} />
      </label>
      <div role="radiogroup" aria-label="สีอวาตาร์" className="flex flex-wrap gap-2">
        {Object.entries(AVATAR_COLORS).map(([key, { tone, label }]) => (
          <label key={key} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold ${tone}`}>
            <input type="radio" name="color" value={key} defaultChecked={(data?.avatar_color ?? "brand") === key} className="accent-brand" />
            {label}
          </label>
        ))}
      </div>
      <button type="submit" className={buttonClass}>บันทึก</button>
    </ActionForm>
  );
}
