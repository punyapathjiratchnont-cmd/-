import { DuckLoading } from "@/components/duck-loading";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { joinTeam } from "@/app/teams/actions";
import { Paper } from "@/components/paper";
import { ActionButton } from "@/components/zform";
import { requireProfile } from "@/lib/profile";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { ACTION, ERR, PAGE, TEXT } from "@/lib/th";

export const metadata = { title: `${PAGE.join.title} | Calender` };

export default function JoinPage(props: PageProps<"/join/[token]">) {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-sm flex-col gap-[18px]">
        <h1 className="text-[30px] font-bold leading-[44px]">{PAGE.join.title}</h1>
        <Suspense fallback={<DuckLoading />}>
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
  const { data: name, error } = await (await createClient()).rpc("preview_invite", { p_token: token });
  if (error) throw new Error(ERR.inviteDead);

  if (!name) {
    return (
      <p className="text-sm">
        {TEXT.inviteDead}
        <Link href="/teams" className="font-semibold text-brand underline">{TEXT.myTeams}</Link>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg font-semibold">{name}</p>
      <ActionButton action={joinTeam} values={{ token }}>{ACTION.joinTeam}</ActionButton>
    </div>
  );
}
