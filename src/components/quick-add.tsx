"use client";

import { useState } from "react";
import { DatePicker } from "@/components/date-picker";
import { Dropdown } from "@/components/dropdown";
import { useT } from "@/hooks/use-settings";
import type { NewTask } from "@/hooks/use-tasks";
import { INBOX, parseQuickAdd, type Priority, type Project } from "@/lib/tasks";

type T = ReturnType<typeof useT>;

export function priorityOptions(t: T): { value: Priority; label: string }[] {
  return [
    { value: 1, label: t("prio.1") },
    { value: 2, label: t("prio.2") },
    { value: 3, label: t("prio.3") },
    { value: 4, label: t("prio.4") },
  ];
}

export function projectOptions(projects: Project[], t: T) {
  return [
    { value: INBOX, label: t("project.inbox") },
    ...projects.map((p) => ({ value: p.id, label: `# ${p.name}` })),
  ];
}

/**
 * ช่องเพิ่มงานแบบ Todoist: พิมพ์ "ส่งรายงาน tomorrow p1 #work" ได้เลย
 * หรือเลือกวัน/ความสำคัญ/โปรเจกต์จากปุ่มด้านล่าง (คำสั่งลัดในข้อความมาก่อน)
 */
export function QuickAdd({
  today,
  projects,
  defaultProject = INBOX,
  defaultDue = null,
  onAdd,
}: {
  today: string;
  projects: Project[];
  defaultProject?: string;
  defaultDue?: string | null;
  onAdd: (task: NewTask) => void;
}) {
  const t = useT();
  const [text, setText] = useState("");
  const [due, setDue] = useState(defaultDue ?? "");
  const [priority, setPriority] = useState<Priority>(4);
  const [project, setProject] = useState(defaultProject);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQuickAdd(text, today, projects);
    if (!parsed.title) return;
    const finalDue = parsed.due ?? (due || null);
    onAdd({
      title: parsed.title,
      // ใส่เวลา/ทำซ้ำในข้อความแต่ไม่ระบุวัน → ใช้วันนี้
      due: finalDue ?? (parsed.time || parsed.repeat ? today : null),
      time: parsed.time,
      repeat: parsed.repeat,
      priority: parsed.priority ?? priority,
      project: parsed.project ?? project,
    });
    setText("");
    setDue(defaultDue ?? "");
    setPriority(4);
    setProject(defaultProject);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-xl border-2 border-indigo p-4">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t("qa.placeholder")}
        aria-label={t("qa.aria")}
        className="w-full bg-transparent px-1 py-1 text-lg outline-none placeholder:text-indigo/50"
      />
      <div className="flex flex-wrap items-center gap-2">
        <DatePicker value={due} onChange={setDue} today={today} size="md" className="w-44" />
        <Dropdown
          label={t("prio.label")}
          value={priority}
          options={priorityOptions(t)}
          onChange={setPriority}
          size="md"
          className="w-40"
        />
        <Dropdown
          label={t("project.label")}
          value={project}
          options={projectOptions(projects, t)}
          onChange={setProject}
          size="md"
          className="w-44"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="ml-auto rounded-full bg-indigo px-6 py-2 font-label text-base uppercase tracking-wide text-cream transition-opacity hover:opacity-85 disabled:opacity-30"
        >
          {t("qa.add")}
        </button>
      </div>
    </form>
  );
}
