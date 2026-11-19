import { Suspense } from "react";
import { Paper } from "@/components/paper";
import { TasksApp, TasksSkeleton } from "@/components/tasks-app";
import { getUserKey } from "@/lib/auth";

export const metadata = { title: "รายการงาน | Calender" };

export default function TasksPage() {
  return (
    <Paper>
      <Suspense fallback={<TasksSkeleton />}>
        <TasksLoader />
      </Suspense>
    </Paper>
  );
}

async function TasksLoader() {
  return <TasksApp userKey={await getUserKey()} />;
}
