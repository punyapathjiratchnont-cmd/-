import { Suspense } from "react";
import { TaskPanel } from "@/components/work/task-panel";
import { TaskDetail } from "@/components/work/task-detail-view";

/** กดงานจากรายการ: เปิดเป็นแผงด้านขวา (คอม) / แผงเลื่อนขึ้น (มือถือ) โดยไม่เปลี่ยนหน้า */
export default function TaskPanelPage(props: PageProps<"/task/[id]">) {
  return (
    <TaskPanel>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-subtle" />}>
        <Detail params={props.params} />
      </Suspense>
    </TaskPanel>
  );
}

async function Detail({ params }: { params: PageProps<"/task/[id]">["params"] }) {
  const { id } = await params;
  return <TaskDetail id={id} />;
}
