import { Suspense } from "react";
import { ProjectView } from "@/components/plan/project-view";
import { Prefetch } from "@/components/prefetch";
import { ProfileGate } from "@/components/profile-gate";
import { ProjectViewSkeleton } from "@/components/skeletons";
import { PLAN } from "@/lib/th";

export const metadata = { title: `${PLAN.project} | Calender` };

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Prefetch next={`/goals/${id}`} needs={[{ kind: "plan" }]}>
      <ProjectView id={id} />
    </Prefetch>
  );
}

export default function Page(props: { params: Promise<{ id: string }> }) {
  return (
    <main className="relative min-h-dvh w-full bg-app px-3 py-5 sm:px-6">
      <Suspense fallback={null}>
        <ProfileGate next="/goals" />
      </Suspense>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 pt-12">
        <Suspense fallback={<ProjectViewSkeleton />}>
          <Content params={props.params} />
        </Suspense>
      </div>
    </main>
  );
}
