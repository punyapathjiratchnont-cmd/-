"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { createTask } from "@/app/work/actions";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui-classes";
import { useAction } from "@/hooks/use-action";
import { FORMS } from "@/lib/schemas";
import { ACTION, FIELD, TASK_TYPE } from "@/lib/th";
import { cn } from "@/lib/utils";
import type { Member, TaskType, WorkProject } from "@/lib/work";

type Input = z.input<(typeof FORMS)["createTask"]>;
type Output = z.output<(typeof FORMS)["createTask"]>;

/**
 * สร้างงานด้วยการพิมพ์แค่ชื่อ (ค่าเริ่มต้น: ผู้รับ = ฉัน, กำหนดส่ง = วันนี้, ความสำคัญ = ปกติ)
 * พิมพ์คำสั่งลัดแบบ to-do เดิมได้ เช่น "พรุ่งนี้ 17:00 p1 #โปรเจกต์"
 */
export function NewTaskForm({
  projects,
  members,
  me,
  defaultOwner,
  parentId,
}: {
  projects: WorkProject[];
  members: Member[];
  me: string;
  defaultOwner: "me" | "pool";
  /** สร้างเป็นงานย่อยของงานร่วมแบบแบ่งงานย่อย */
  parentId?: string;
}) {
  const focus = useSearchParams().get("new") === "1";
  const defaults: Input = { title: "", projectId: projects[0]?.id ?? "", ownerId: defaultOwner === "me" ? me : "", type: "single", parentId: parentId ?? "" };
  const form = useForm<Input, unknown, Output>({ resolver: zodResolver(FORMS.createTask), defaultValues: defaults });
  const projectId = form.watch("projectId");
  const type = (form.watch("type") ?? "single") as TaskType;
  const teamId = projects.find((p) => p.id === projectId)?.team_id;
  const mutation = useAction(createTask, { onDone: () => form.reset({ ...form.getValues(), title: "" }) });
  const select = cn(inputClass, "min-w-0 max-sm:px-2 max-sm:text-sm sm:w-auto sm:max-w-48");
  const error = form.formState.errors.title?.message;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => mutation.mutate({ ...v, ownerId: v.ownerId ?? "", parentId: parentId ?? "", projectId: v.projectId ?? "" }))}
      className="flex flex-col gap-2"
    >
      <div className={cn("grid gap-2 sm:flex sm:flex-row sm:flex-wrap", parentId ? "grid-cols-1" : "grid-cols-3")}>
        <input
          id="new-task"
          autoFocus={focus}
          aria-label={FIELD.title}
          aria-invalid={Boolean(error)}
          placeholder={parentId ? FIELD.newSubtask : FIELD.newTask}
          className={cn(inputClass, "col-span-full sm:min-w-60 sm:flex-1")}
          {...form.register("title")}
        />
        {parentId ? null : (
          <>
            <select aria-label={FIELD.project} className={select} {...form.register("projectId")}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select
              aria-label={FIELD.taskType}
              className={select}
              {...form.register("type", { onChange: (e) => e.target.value !== "single" && !form.getValues("ownerId") && form.setValue("ownerId", me) })}
            >
              {(Object.keys(TASK_TYPE) as TaskType[]).map((t) => (
                <option key={t} value={t}>{t === "single" ? TASK_TYPE.single : FIELD.shared(TASK_TYPE[t])}</option>
              ))}
            </select>
          </>
        )}
        <select aria-label={type === "single" ? FIELD.owner : FIELD.coordinator} className={select} {...form.register("ownerId")}>
          {type === "single" ? <option value="">{FIELD.pool}</option> : null}
          {members
            .filter((m) => !teamId || m.team_id === teamId)
            .map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {type === "single" ? "" : FIELD.coordinatorPrefix}
                {m.user_id === me ? FIELD.me : m.name}
              </option>
            ))}
        </select>
        <Button type="submit" disabled={mutation.isPending} className="col-span-full shrink-0">{parentId ? ACTION.addSubtask : ACTION.addTask}</Button>
      </div>
      {error ? <p role="alert" className="text-[13px] font-medium text-danger">{error}</p> : null}
    </form>
  );
}
