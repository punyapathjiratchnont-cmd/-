"use client";

import { ChevronRight, FolderKanban, Plus, Target } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { HealthBadge, PlanForm, PlanTaskRow, ProgressBar, StatusBadge, useDropTask, usePlan, type PlanFormTarget } from "@/components/plan/plan-ui";
import { Button } from "@/components/ui/button";
import { formatDayWithYear } from "@/lib/date";
import { buildTree, canNest, healthOf, MAX_DEPTH } from "@/lib/plan";
import type { Goal, PlanData, Project } from "@/lib/plan-data";
import { PLAN } from "@/lib/th";
import { cn } from "@/lib/utils";
import { todayKey } from "@/lib/work";

type Tree = ReturnType<typeof buildTree<Goal, Project, PlanData["tasks"][number]>>;

function ProjectRow({ project, tree, data, depth }: { project: Project; tree: Tree; data: PlanData; depth: number }) {
  const stats = tree.projectStats(project.id);
  const drop = useDropTask(project.id, data);
  const owner = data.members.find((m) => m.id === project.owner_id)?.name;
  return (
    <li {...drop.props} className={cn("rounded-xl border border-line bg-surface p-3", drop.over && "border-brand ring-2 ring-brand")} style={{ marginLeft: depth * 16 }}>
      <Link href={`/goals/${project.id}`} className="flex min-h-11 flex-wrap items-center gap-2 hover:text-ink-2">
        <FolderKanban aria-hidden="true" className="size-5 shrink-0 text-ink-2" />
        <span className="min-w-0 flex-1 break-words text-[15px] font-semibold">{project.name}</span>
        <StatusBadge status={project.status} />
        <HealthBadge health={healthOf(stats, project.target_date, project.status, project.health_override, todayKey())} />
      </Link>
      <ProgressBar stats={stats} className="mt-1" />
      {owner || project.target_date ? (
        <p className="mt-1 text-sm text-ink-2">
          {owner ? `${PLAN.owner} ${owner}` : null}
          {owner && project.target_date ? " · " : null}
          {project.target_date ? `${PLAN.targetDate} ${formatDayWithYear(project.target_date)}` : null}
        </p>
      ) : null}
    </li>
  );
}

function GoalBranch({ goal, tree, data, depth, closed, toggle, edit }: { goal: Goal; tree: Tree; data: PlanData; depth: number; closed: Set<string>; toggle: (id: string) => void; edit: (t: PlanFormTarget) => void }) {
  const stats = tree.goalStats(goal.id);
  const open = !closed.has(goal.id);
  const children = tree.childGoals(goal.id);
  const projects = tree.projectsOf(goal.id);
  const owner = data.members.find((m) => m.id === goal.owner_id)?.name;
  return (
    <li className="flex flex-col gap-2">
      <div className="rounded-2xl border border-line bg-surface p-3 shadow-xs" style={{ marginLeft: depth * 16 }}>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-expanded={open} aria-label={`${open ? PLAN.collapse : PLAN.expand}: ${goal.name}`} onClick={() => toggle(goal.id)} className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-subtle">
            <ChevronRight aria-hidden="true" className={cn("size-5 transition-transform", open && "rotate-90")} />
          </button>
          <Target aria-hidden="true" className="size-5 shrink-0 text-ink-2" />
          <button type="button" onClick={() => edit({ kind: "goal", item: goal })} className="min-h-11 min-w-0 flex-1 cursor-pointer break-words text-left text-base font-bold hover:text-ink-2">
            {goal.name}
          </button>
          <StatusBadge status={goal.status} />
          <HealthBadge health={healthOf(stats, goal.target_date, goal.status, goal.health_override, todayKey())} />
        </div>
        <ProgressBar stats={stats} className="mt-1" />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {owner ? <span className="text-sm text-ink-2">{PLAN.owner} {owner}</span> : null}
          {goal.target_date ? <span className="text-sm text-ink-2">· {PLAN.targetDate} {formatDayWithYear(goal.target_date)}</span> : null}
          <span className="ml-auto flex flex-wrap gap-2">
            {canNest(data.goals.filter((g) => !g.archived), null, goal.id) ? (
              <Button type="button" variant="outline" className="min-h-11" onClick={() => edit({ kind: "goal", parentId: goal.id })}>
                <Plus aria-hidden="true" className="size-4" />
                {PLAN.addSubGoal}
              </Button>
            ) : null}
            <Button type="button" variant="outline" className="min-h-11" onClick={() => edit({ kind: "project", goalId: goal.id })}>
              <Plus aria-hidden="true" className="size-4" />
              {PLAN.project}
            </Button>
          </span>
        </div>
      </div>
      {open ? (
        children.length || projects.length ? (
          <ul className="flex flex-col gap-2">
            {children.map((g) => (
              <GoalBranch key={g.id} goal={g} tree={tree} data={data} depth={depth + 1} closed={closed} toggle={toggle} edit={edit} />
            ))}
            {projects.map((p) => (
              <ProjectRow key={p.id} project={p} tree={tree} data={data} depth={depth + 1} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-2" style={{ marginLeft: (depth + 1) * 16 }}>
            {PLAN.emptyGoal}
          </p>
        )
      ) : null}
    </li>
  );
}

export function GoalsTree() {
  const data = usePlan();
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<PlanFormTarget | null>(null);
  const looseDrop = useDropTask(null, data);

  if (!data.ready || !data.teamId) {
    return (
      <p role="alert" className="rounded-2xl bg-pending-soft p-4 text-[15px] font-semibold text-pending">
        {data.ready ? PLAN.noTeam : PLAN.notReady}
      </p>
    );
  }

  const tree = buildTree(data.goals, data.projects, data.tasks, todayKey());
  const roots = tree.childGoals(null);
  const orphanProjects = tree.projectsOf(null);
  const loose = tree.looseTasks().filter((t) => !t.done_at);
  const liveProjects = data.projects.filter((p) => !p.archived);
  const toggle = (id: string) =>
    setClosed((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="min-h-11" onClick={() => setForm({ kind: "goal" })}>
          <Plus aria-hidden="true" className="size-4" />
          {PLAN.addGoal}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={() => setForm({ kind: "project" })}>
          <Plus aria-hidden="true" className="size-4" />
          {PLAN.addProject}
        </Button>
      </div>
      <p className="text-sm text-ink-2">
        {PLAN.dropHint} · {`ซ้อนได้ ${MAX_DEPTH} ชั้น`}
      </p>

      {roots.length ? (
        <ul className="flex flex-col gap-3">
          {roots.map((g) => (
            <GoalBranch key={g.id} goal={g} tree={tree} data={data} depth={0} closed={closed} toggle={toggle} edit={setForm} />
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-5 text-[15px] text-ink-2">{PLAN.empty}</p>
      )}

      {orphanProjects.length ? (
        <section aria-label={PLAN.noGoalProjects} className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">{PLAN.noGoalProjects}</h2>
          <ul className="flex flex-col gap-2">
            {orphanProjects.map((p) => (
              <ProjectRow key={p.id} project={p} tree={tree} data={data} depth={0} />
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label={PLAN.loose} {...looseDrop.props} className={cn("flex flex-col gap-1 rounded-2xl border border-line bg-surface p-3", looseDrop.over && "border-brand ring-2 ring-brand")}>
        <h2 className="text-lg font-bold">
          {PLAN.loose} <span className="text-sm text-ink-2">{loose.length}</span>
        </h2>
        {loose.length ? (
          <ul>
            {loose.map((t) => (
              <PlanTaskRow key={t.id} task={t} projects={liveProjects} />
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-ink-2">{PLAN.noLoose}</p>
        )}
      </section>

      {form ? <PlanForm key={form.kind + (form.item?.id ?? "new")} target={form} data={data} onClose={() => setForm(null)} /> : null}
    </div>
  );
}
