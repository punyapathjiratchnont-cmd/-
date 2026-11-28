import { Prefetch } from "@/components/prefetch";
import { PoolView } from "@/components/work/views";
import { WorkShell } from "@/components/work/work-shell";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.pool.title} | Calender` };

export default function Page() {
  return (
    <WorkShell title={PAGE.pool.title} subtitle={PAGE.pool.subtitle}>
      <Prefetch next="/pool" needs={[{ kind: "work" }]}>
        <PoolView />
      </Prefetch>
    </WorkShell>
  );
}
