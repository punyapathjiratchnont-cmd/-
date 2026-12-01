import { DuckLoading } from "@/components/duck-loading";
import { Suspense } from "react";
import { Prefetch } from "@/components/prefetch";
import { TaskDetail } from "@/components/work/task-detail";
import { TaskPanel } from "@/components/work/task-panel";

/** กดงานจากรายการ: เปิดเป็นแผงด้านขวา (คอม) / แผงเลื่อนขึ้น (มือถือ) โดยไม่เปลี่ยนหน้า */
export default function TaskPanelPage(props: PageProps<"/task/[id]">) {
  return (
    <TaskPanel>
      <Suspense fallback={<DuckLoading />}>
        <Detail params={props.params} />
      </Suspense>
    </TaskPanel>
  );
}

async function Detail({ params }: { params: PageProps<"/task/[id]">["params"] }) {
  const { id } = await params;
  return (
    <Prefetch next={`/task/${id}`} needs={[{ kind: "work" }, { kind: "task", id }]}>
      <TaskDetail id={id} panel />
    </Prefetch>
  );
}
