import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { joinTeam } from "@/app/teams/actions";
import { ActionForm } from "@/components/form-ui";
import { buttonClass } from "@/components/ui-classes";
import { Paper } from "@/components/paper";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "เข้าร่วมทีม | Calender" };

export default function JoinPage(props: PageProps<"/join/[token]">) {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-sm flex-col gap-[18px]">
        <h1 className="text-[30px] font-bold leading-[44px]">เข้าร่วมทีม</h1>
        <Suspense fallback={<div className="h-32 animate-pulse rounded-2xl bg-subtle" />}>
          <Invite params={props.params} />
        </Suspense>
      </div>
    </Paper>
  );
}

async function Invite({ params }: { params: PageProps<"/join/[token]">["params"] }) {
  if (!AUTH_ENABLED) redirect("/login");
  const { token } = await params;
  await requireProfile(`/join/${token}`);
  const supabase = await createClient();
  const { data: name, error } = await supabase.rpc("preview_invite", { p_token: token });
  if (error) throw new Error("เปิดลิงก์เชิญไม่สำเร็จ");

  if (!name) {
    return (
      <p className="text-sm">
        ลิงก์เชิญใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากเพื่อนในทีม{" "}
        <Link href="/teams" className="font-semibold text-brand underline">ดูทีมของฉัน</Link>
      </p>
    );
  }
  return (
    <ActionForm action={joinTeam} className="flex flex-col gap-3">
      <p className="text-lg font-semibold">{name}</p>
      <input type="hidden" name="token" value={token} />
      <button type="submit" className={buttonClass}>เข้าร่วมทีมนี้</button>
    </ActionForm>
  );
}
