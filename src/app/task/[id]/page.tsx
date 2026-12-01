import { DuckLoading } from "@/components/duck-loading";
import Link from "next/link";
import { Suspense } from "react";
import { Paper } from "@/components/paper";
import { Prefetch } from "@/components/prefetch";
import { TaskDetail } from "@/components/work/task-detail";
import { PAGE } from "@/lib/th";

export const metadata = { title: `${PAGE.task.title} | Calender` };

/** เปิดลิงก์ตรงหรือรีเฟรช: แสดงเต็มหน้า (กดจากรายการจะเปิดเป็นแผงแทน ดู app/@panel) */
export default function TaskPage(props: PageProps<"/task/[id]">) {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <Link href="/my" className="text-[13px] text-ink-2 hover:text-brand">{PAGE.task.back}</Link>
        <Suspense fallback={<DuckLoading />}>
          <Detail params={props.params} />
        </Suspense>
      </div>
    </Paper>
  );
}

async function Detail({ params }: { params: PageProps<"/task/[id]">["params"] }) {
  const { id } = await params;
  return (
    <Prefetch next={`/task/${id}`} needs={[{ kind: "work" }, { kind: "task", id }]}>
      <TaskDetail id={id} />
    </Prefetch>
  );
}
