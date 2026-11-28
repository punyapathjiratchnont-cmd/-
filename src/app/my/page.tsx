import { Prefetch } from "@/components/prefetch";
import { MyView } from "@/components/work/views";
import { WorkShell } from "@/components/work/work-shell";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.my.title} | Calender` };

export default function Page() {
  return (
    <WorkShell title={PAGE.my.title} subtitle={PAGE.my.subtitle}>
      <Prefetch next="/my" needs={[{ kind: "work" }]}>
        <MyView />
      </Prefetch>
    </WorkShell>
  );
}
