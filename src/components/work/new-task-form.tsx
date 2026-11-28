"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createTask } from "@/app/work/actions";
import { ActionForm } from "@/components/form-ui";
import { buttonClass, inputClass } from "@/components/ui-classes";
import { TYPE_LABEL, type Member, type TaskType, type WorkProject } from "@/lib/work";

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
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [type, setType] = useState<TaskType>("single");
  const focus = useSearchParams().get("new") === "1";
  const teamId = projects.find((p) => p.id === projectId)?.team_id;
  const select = `${inputClass} sm:w-auto sm:max-w-48`;

  return (
    <ActionForm action={createTask} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <input
        id="new-task"
        name="title"
        required
        autoFocus={focus}
        aria-label="ชื่องาน"
        placeholder={parentId ? "ชื่องานย่อย" : "งานใหม่ เช่น ส่งใบเสนอราคา พรุ่งนี้ 17:00 p1"}
        className={`${inputClass} sm:min-w-60 sm:flex-1`}
      />
      {parentId ? (
        <input type="hidden" name="parentId" value={parentId} />
      ) : (
        <>
          <select name="projectId" aria-label="โปรเจกต์" value={projectId} onChange={(e) => setProjectId(e.target.value)} className={select}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select name="type" aria-label="ชนิดงาน" value={type} onChange={(e) => setType(e.target.value as TaskType)} className={select}>
            {(Object.keys(TYPE_LABEL) as TaskType[]).map((t) => (
              <option key={t} value={t}>{t === "single" ? "งานเดี่ยว" : `งานร่วม: ${TYPE_LABEL[t]}`}</option>
            ))}
          </select>
        </>
      )}
      <select
        key={`${teamId}-${type}`}
        name="ownerId"
        aria-label={type === "single" ? "ผู้รับผิดชอบ" : "ผู้ประสานงาน"}
        defaultValue={defaultOwner === "me" || type !== "single" ? me : ""}
        className={select}
      >
        {type === "single" ? <option value="">กองกลาง</option> : null}
        {members
          .filter((m) => m.team_id === teamId)
          .map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {type === "single" ? "" : "ประสานงาน: "}
              {m.user_id === me ? "ฉัน" : m.name}
            </option>
          ))}
      </select>
      <button type="submit" className={`${buttonClass} shrink-0`}>{parentId ? "เพิ่มงานย่อย" : "เพิ่มงาน"}</button>
    </ActionForm>
  );
}
