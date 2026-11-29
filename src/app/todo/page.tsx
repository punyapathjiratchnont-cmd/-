import { Suspense } from "react";
import { Prefetch } from "@/components/prefetch";
import { ProfileGate } from "@/components/profile-gate";
import { TodoPageSkeleton } from "@/components/skeletons";
import { TodoBoard } from "@/components/todo/todo-board";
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
          <p className="text-sm text-ink-2">เลือกแท็กโปรเจกต์เพื่อดูเป้าหมาย ความคืบหน้า และงานทั้งหมดในโปรเจกต์นั้น</p>
        </header>
        <Suspense fallback={<TodoPageSkeleton />}>
          <Prefetch next="/todo" needs={[{ kind: "todos" }, { kind: "plan" }]}>
            <TodoBoard />
          </Prefetch>
        </Suspense>
      </div>
    </main>
  );
}
