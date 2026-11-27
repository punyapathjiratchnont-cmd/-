"use client";

import { useState } from "react";
import { createTask } from "@/app/work/actions";
import { ActionForm, buttonClass, inputClass } from "@/components/form-ui";
import type { Member, WorkProject } from "@/lib/work";

/** เพิ่มงานด่วน: พิมพ์คำสั่งลัดแบบ to-do เดิมได้ + เลือกโปรเจกต์และผู้รับ */
export function NewTaskForm({
  projects,
  members,
  me,
  defaultOwner,
}: {
  projects: WorkProject[];
  members: Member[];
  me: string;
  defaultOwner: "me" | "pool";
}) {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const teamId = projects.find((p) => p.id === projectId)?.team_id;
  const select = `${inputClass} sm:w-auto sm:max-w-44`;

  return (
    <ActionForm action={createTask} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <input
        name="title"
        required
        aria-label="ชื่องาน"
        placeholder="งานใหม่ เช่น ส่งใบเสนอราคา พรุ่งนี้ 17:00 p1"
        className={`${inputClass} sm:min-w-60 sm:flex-1`}
      />
      <select name="projectId" aria-label="โปรเจกต์" value={projectId} onChange={(e) => setProjectId(e.target.value)} className={select}>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
      <select key={teamId} name="ownerId" aria-label="ผู้รับผิดชอบ" defaultValue={defaultOwner === "me" ? me : ""} className={select}>
        <option value="">กองกลาง</option>
        {members
          .filter((m) => m.team_id === teamId)
          .map((m) => (
            <option key={m.user_id} value={m.user_id}>{m.user_id === me ? "ฉัน" : m.name}</option>
          ))}
      </select>
      <button type="submit" className={`${buttonClass} shrink-0`}>เพิ่มงาน</button>
    </ActionForm>
  );
}
