import { Prefetch } from "@/components/prefetch";
import { BoardView } from "@/components/work/views";
import { WorkShell } from "@/components/work/work-shell";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.board.title} | Calender` };

export default function Page() {
  return (
    <WorkShell title={PAGE.board.title} subtitle={PAGE.board.subtitle} wide>
      <Prefetch next="/board" needs={[{ kind: "work" }]}>
        <BoardView />
      </Prefetch>
    </WorkShell>
  );
}
