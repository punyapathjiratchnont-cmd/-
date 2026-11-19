"use client";

import { useState } from "react";
import { DatePicker } from "@/components/date-picker";
import { Dropdown } from "@/components/dropdown";
import { priorityOptions, projectOptions } from "@/components/quick-add";
import { TaskImages } from "@/components/task-images";
import { TaskCheckbox } from "@/components/task-item";
import { useT } from "@/hooks/use-settings";
import { useTasks } from "@/hooks/use-tasks";
import { useToday } from "@/hooks/use-today";
import { pad } from "@/lib/date";
import { INBOX, REMINDER_MINUTES, REPEATS, type Priority, type Repeat } from "@/lib/tasks";

const TIME_OPTIONS = Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);
const NO_REMINDER = -1;

const fieldBox =
  "w-full rounded-lg border-2 border-indigo bg-transparent px-3 py-2 outline-none focus:bg-cream-dark";

/** input ที่แก้ได้อิสระ แล้วค่อยบันทึกตอนออกจากช่อง (blur) / กด Enter */
function CommitInput({
  value,
  onCommit,
  className,
  label,
}: {
  value: string;
  onCommit: (v: string) => void;
  className: string;
  label: string;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const clean = draft.trim();
        if (clean && clean !== value) onCommit(clean);
        else setDraft(value); // ห้ามชื่อว่าง
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      aria-label={label}
      className={className}
    />
  );
}

function CommitTextarea({
  value,
  onCommit,
  placeholder,
  label,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder: string;
  label: string;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <textarea
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
      rows={3}
      placeholder={placeholder}
      aria-label={label}
      className={`${fieldBox} resize-y placeholder:text-indigo/50`}
    />
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </div>
  );
}

/**
 * หน้ารายละเอียดงานแบบ Todoist — แก้แล้วบันทึกทันที ไม่มีปุ่มบันทึก
 * ซ้าย: ชื่อ / รายละเอียด / งานย่อย / รูป   ขวา (มือถือจะเรียงต่อด้านล่าง): โปรเจกต์ วันที่ เวลา แจ้งเตือน ทำซ้ำ เดดไลน์ ความสำคัญ ป้ายกำกับ
 */
export function TaskDetail({
  userKey,
  taskId,
  onClose,
}: {
  userKey: string;
  taskId: string;
  onClose: () => void;
}) {
  const t = useT();
  const today = useToday();
  const api = useTasks(userKey);
  const { projects, updateTask } = api;
  const task = api.tasks.find((x) => x.id === taskId);

  const [subDraft, setSubDraft] = useState("");
  const [labelDraft, setLabelDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!task || !today) return null;

  const patch = (p: Parameters<typeof updateTask>[1]) => updateTask(task.id, p);
  /** ตั้งเวลา/แจ้งเตือน/ทำซ้ำ โดยยังไม่มีวัน → ใช้วันนี้ให้เลย */
  const withDate = (p: Parameters<typeof updateTask>[1]) => patch({ due: task.due ?? today, ...p });

  const projectName =
    task.project === INBOX ? t("project.inbox") : (projects.find((p) => p.id === task.project)?.name ?? "");
  const doneSubs = task.subtasks.filter((s) => s.done).length;
  const progress = task.subtasks.length ? (doneSubs / task.subtasks.length) * 100 : 0;

  const timeOptions = [
    { value: "", label: t("td.noTime") },
    ...(task.time && !TIME_OPTIONS.includes(task.time) ? [...TIME_OPTIONS, task.time].sort() : TIME_OPTIONS).map(
      (v) => ({ value: v, label: v }),
    ),
  ];
  const reminderOptions = [
    { value: NO_REMINDER, label: t("td.noReminder") },
    ...REMINDER_MINUTES.map((m) => ({ value: m, label: t(`td.rem.${m}` as "td.rem.0") })),
  ];
  const repeatOptions: { value: Repeat | ""; label: string }[] = [
    { value: "", label: t("td.noRepeat") },
    ...REPEATS.map((r) => ({ value: r, label: t(`td.rep.${r}` as "td.rep.daily") })),
  ];

  const addLabel = () => {
    const clean = labelDraft.trim().replace(/^@/, "").replace(/\s+/g, "-");
    if (clean && !task.labels.includes(clean)) patch({ labels: [...task.labels, clean] });
    setLabelDraft("");
  };

  const close = (el: HTMLElement) => el.closest("dialog")?.close();

  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      // เลื่อนได้ทั้งหน้าต่าง (จอเตี้ยก็ใช้ได้) — เมนู dropdown / date picker ที่ล้นกรอบจะขยายพื้นที่เลื่อนแทนการถูกตัด
      className="m-auto max-h-[94vh] w-[min(96vw,58rem)] overflow-y-auto rounded-2xl border-2 border-indigo bg-cream p-0 text-indigo backdrop:bg-[#14162a]/60"
    >
      <div className="flex flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b-2 border-indigo bg-cream px-5 py-2">
          <span className="truncate text-sm font-medium"># {projectName}</span>
          <button
            type="button"
            onClick={(e) => close(e.currentTarget)}
            aria-label={t("td.close")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-2xl leading-none transition-colors hover:bg-cream-dark"
          >
            ×
          </button>
        </header>

        <div className="grid md:grid-cols-[1fr_17rem]">
          {/* ---- ซ้าย ---- */}
          <div className="flex flex-col gap-7 p-5">
            <div className="flex items-start gap-3">
              <div className="pt-2.5">
                <TaskCheckbox
                  task={task}
                  onToggle={() => {
                    api.completeTask(task, today);
                  }}
                />
              </div>
              <CommitInput
                key={task.id}
                value={task.title}
                onCommit={(title) => patch({ title })}
                label={t("td.untitled")}
                className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1.5 text-2xl font-semibold outline-none focus:bg-cream-dark"
              />
            </div>

            <CommitTextarea
              key={`${task.id}-notes`}
              value={task.notes}
              onCommit={(notes) => patch({ notes })}
              placeholder={t("td.descPlaceholder")}
              label={t("td.description")}
            />

            <section aria-labelledby="sub-heading" className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 id="sub-heading" className="text-lg font-semibold">
                  {t("td.subtasks")}{" "}
                  <span className="font-normal opacity-60">
                    {doneSubs}/{task.subtasks.length}
                  </span>
                </h3>
              </div>
              {task.subtasks.length ? (
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress)}
                  className="h-1.5 overflow-hidden rounded-full bg-indigo/15"
                >
                  <div className="h-full rounded-full bg-indigo transition-all" style={{ width: `${progress}%` }} />
                </div>
              ) : null}
              <ul>
                {task.subtasks.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 border-b border-indigo/25 py-2.5">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={s.done}
                      aria-label={s.title}
                      onClick={() => api.toggleSubtask(task.id, s.id)}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-indigo transition-colors ${
                        s.done ? "bg-indigo text-cream" : "hover:bg-cream-dark"
                      }`}
                    >
                      {s.done ? (
                        <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
                          <path d="M2.5 6.5l2.5 2.5 4.5-5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                        </svg>
                      ) : null}
                    </button>
                    <span className={`min-w-0 flex-1 break-words text-lg ${s.done ? "line-through opacity-50" : ""}`}>
                      {s.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => api.deleteSubtask(task.id, s.id)}
                      aria-label={t("td.deleteSubtask", { title: s.title })}
                      className="flex h-9 w-9 items-center justify-center rounded-full opacity-60 hover:bg-cream-dark hover:opacity-100"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  api.addSubtask(task.id, subDraft);
                  setSubDraft("");
                }}
                className="flex items-center gap-2"
              >
                <span aria-hidden="true" className="px-1 text-xl leading-none">
                  +
                </span>
                <input
                  value={subDraft}
                  onChange={(e) => setSubDraft(e.target.value)}
                  placeholder={t("td.addSubtask")}
                  aria-label={t("td.addSubtask")}
                  className="min-w-0 flex-1 bg-transparent py-2 text-lg outline-none placeholder:text-indigo/50"
                />
                <button
                  type="submit"
                  disabled={!subDraft.trim()}
                  className="rounded-full bg-indigo px-4 py-1.5 text-sm font-medium text-cream transition-opacity hover:opacity-85 disabled:opacity-30"
                >
                  {t("cal.add")}
                </button>
              </form>
            </section>

            <section aria-labelledby="img-heading" className="flex flex-col gap-3">
              <h3 id="img-heading" className="text-lg font-semibold">
                {t("td.images")} <span className="font-normal opacity-60">{task.images.length || ""}</span>
              </h3>
              <TaskImages
                images={task.images}
                onAdd={(files) => api.addImages(task.id, files)}
                onRemove={(id) => api.removeImage(task.id, id)}
              />
            </section>
          </div>

          {/* ---- ขวา / ล่างบนมือถือ ---- */}
          <aside className="flex flex-col gap-4 border-t-2 border-indigo p-5 md:border-l-2 md:border-t-0 md:bg-cream-dark/60">
            <Field label={t("td.project")}>
              <Dropdown
                label={t("td.project")}
                value={task.project}
                options={projectOptions(projects, t)}
                onChange={(project) => patch({ project })}
                size="md"
              />
            </Field>

            <Field label={t("td.date")}>
              <DatePicker value={task.due ?? ""} onChange={(due) => patch({ due: due || null })} today={today} size="md" />
            </Field>

            <Field label={t("td.time")}>
              <Dropdown
                label={t("td.time")}
                value={task.time ?? ""}
                options={timeOptions}
                onChange={(time) => withDate({ time: time || null })}
                size="md"
              />
            </Field>

            <Field label={t("td.reminder")}>
              <Dropdown
                label={t("td.reminder")}
                value={task.reminder ?? NO_REMINDER}
                options={reminderOptions}
                onChange={(v) => {
                  if (v === NO_REMINDER) return patch({ reminder: null });
                  withDate({ reminder: v });
                  // ขออนุญาตแจ้งเตือนของเบราว์เซอร์ตอนผู้ใช้ตั้งการแจ้งเตือนครั้งแรก
                  if (typeof Notification !== "undefined" && Notification.permission === "default") {
                    void Notification.requestPermission();
                  }
                }}
                size="md"
              />
              {task.reminder !== null ? <p className="text-xs opacity-70">{t("td.reminderHint")}</p> : null}
            </Field>

            <Field label={t("td.repeat")}>
              <Dropdown
                label={t("td.repeat")}
                value={task.repeat ?? ""}
                options={repeatOptions}
                onChange={(repeat) => (repeat ? withDate({ repeat }) : patch({ repeat: null }))}
                size="md"
              />
            </Field>

            <Field label={t("td.deadline")}>
              <DatePicker
                value={task.deadline ?? ""}
                onChange={(deadline) => patch({ deadline: deadline || null })}
                today={today}
                size="md"
              />
            </Field>

            <Field label={t("td.priority")}>
              <Dropdown
                label={t("td.priority")}
                value={task.priority}
                options={priorityOptions(t)}
                onChange={(priority: Priority) => patch({ priority })}
                size="md"
              />
            </Field>

            <Field label={t("td.labels")}>
              {task.labels.length ? (
                <ul className="flex flex-wrap gap-1.5">
                  {task.labels.map((label) => (
                    <li
                      key={label}
                      className="flex items-center gap-1 rounded-full border-2 border-indigo py-0.5 pl-3 pr-1 text-sm"
                    >
                      @{label}
                      <button
                        type="button"
                        onClick={() => patch({ labels: task.labels.filter((l) => l !== label) })}
                        aria-label={t("td.removeLabel", { name: label })}
                        className="flex h-6 w-6 items-center justify-center rounded-full leading-none hover:bg-cream-dark"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <input
                value={labelDraft}
                onChange={(e) => setLabelDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLabel();
                  }
                }}
                onBlur={addLabel}
                placeholder={t("td.addLabel")}
                aria-label={t("td.labels")}
                className={`${fieldBox} text-sm placeholder:text-indigo/50`}
              />
            </Field>

            <div className="border-t border-indigo/30 pt-4">
              {confirmDelete ? (
                <div className="flex flex-col gap-2">
                  <p className="text-sm">{t("td.deleteConfirm")}</p>
                  <div className="flex gap-2 text-sm font-medium">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="flex-1 rounded-full border-2 border-indigo px-4 py-2 transition-colors hover:bg-indigo hover:text-cream"
                    >
                      {t("ed.cancel")}
                    </button>
                    <button
                      type="button"
                      autoFocus
                      onClick={() => {
                        api.deleteTask(task.id);
                        onClose();
                      }}
                      className="flex-1 rounded-full bg-indigo px-4 py-2 text-cream transition-opacity hover:opacity-85"
                    >
                      {t("proj.confirmDelete")}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full rounded-full border-2 border-indigo px-4 py-2 text-sm font-medium transition-colors hover:bg-indigo hover:text-cream"
                >
                  {t("ed.delete")}
                </button>
              )}
            </div>
          </aside>
        </div>
      </div>
    </dialog>
  );
}
