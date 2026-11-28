import Link from "next/link";
import { Suspense } from "react";
import { Paper } from "@/components/paper";
import { TaskDetail } from "@/components/work/task-detail-view";

export const metadata = { title: "รายละเอียดงาน | Calender" };

/** เปิดลิงก์ตรงหรือรีเฟรช: แสดงเต็มหน้า (กดจากรายการจะเปิดเป็นแผงแทน ดู app/@panel) */
export default function TaskPage(props: PageProps<"/task/[id]">) {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <Link href="/my" className="text-[13px] text-ink-2 hover:text-brand">← งานของฉัน</Link>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-subtle" />}>
          <Detail params={props.params} />
        </Suspense>
      </div>
    </Paper>
  );
}

async function Detail({ params }: { params: PageProps<"/task/[id]">["params"] }) {
  const { id } = await params;
  return <TaskDetail id={id} />;
}
