import { firstTeamId, Prefetch } from "@/components/prefetch";
import { NeedProject } from "@/components/work/need-project";
import { TeamView } from "@/components/work/views";
import { TodayLabel, WorkShell } from "@/components/work/work-shell";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.team.title} | Calender` };

export default function Page(props: PageProps<"/team">) {
  return (
    <WorkShell title={PAGE.team.title} subtitle={<TodayLabel />}>
      <TeamToday searchParams={props.searchParams} />
    </WorkShell>
  );
}

async function TeamToday({ searchParams }: { searchParams: PageProps<"/team">["searchParams"] }) {
  const { team } = await searchParams;
  const teamId = await firstTeamId(typeof team === "string" ? team : undefined);
  if (!teamId) return <NeedProject />;
  return (
    <Prefetch next="/team" needs={[{ kind: "work" }, { kind: "teamDay", teamId }]}>
      <TeamView teamId={teamId} />
    </Prefetch>
  );
}
