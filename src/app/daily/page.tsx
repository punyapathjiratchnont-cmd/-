import { firstTeamId, Prefetch } from "@/components/prefetch";
import { NeedProject } from "@/components/work/need-project";
import { DailyView } from "@/components/work/views";
import { TodayLabel, WorkShell } from "@/components/work/work-shell";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.daily.title} | Calender` };

export default function Page(props: PageProps<"/daily">) {
  return (
    <WorkShell title={PAGE.daily.title} subtitle={<TodayLabel />}>
      <Daily searchParams={props.searchParams} />
    </WorkShell>
  );
}

async function Daily({ searchParams }: { searchParams: PageProps<"/daily">["searchParams"] }) {
  const { team } = await searchParams;
  const teamId = await firstTeamId(typeof team === "string" ? team : undefined);
  if (!teamId) return <NeedProject />;
  return (
    <Prefetch next="/daily" needs={[{ kind: "work" }, { kind: "daily", teamId }]}>
      <DailyView teamId={teamId} />
    </Prefetch>
  );
}
