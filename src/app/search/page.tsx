import { Prefetch } from "@/components/prefetch";
import { SearchView } from "@/components/work/search-view";
import { WorkShell } from "@/components/work/work-shell";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.search.title} | Calender` };

export default function Page() {
  return (
    <WorkShell title={PAGE.search.title} subtitle={PAGE.search.subtitle}>
      <Prefetch next="/search" needs={[{ kind: "work" }]}>
        <SearchView />
      </Prefetch>
    </WorkShell>
  );
}
