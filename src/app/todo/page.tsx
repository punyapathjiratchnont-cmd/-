import { Suspense } from "react";
import { Prefetch } from "@/components/prefetch";
import { ProfileGate } from "@/components/profile-gate";
import { DuckLoading } from "@/components/duck-loading";
import { TodoBoard } from "@/components/todo/todo-board";
import { TaskTabs } from "@/components/work/task-tabs";
import { TODO } from "@/lib/th";

export const metadata = { title: `${TODO.pageTitle} | Calender` };

export default function Page() {
  return (
    <main className="relative min-h-dvh w-full bg-app px-3 py-5 sm:px-6">
      <Suspense fallback={null}>
        <ProfileGate next="/todo" />
      </Suspense>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <header className="min-h-12 pr-32">
          <h1 className="text-2xl font-bold">{TODO.pageTitle}</h1>
          <p className="text-sm text-ink-2">{TODO.subtitle}</p>
        </header>
        <TaskTabs />
        <Suspense fallback={<DuckLoading />}>
          <Prefetch next="/todo" needs={[{ kind: "work" }, { kind: "plan" }]}>
            <TodoBoard />
          </Prefetch>
        </Suspense>
      </div>
    </main>
  );
}
