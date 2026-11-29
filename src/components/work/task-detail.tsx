"use client";

import Link from "next/link";
import {
  addComment,
  addItem,
  assignTask,
  deleteTask,
  removeItem,
  restoreTask,
  setReviewer,
  setStatus,
  toggleItem,
  updateTask,
} from "@/app/work/actions";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { ActionButton, ZForm } from "@/components/zform";
import { Attachments } from "@/components/work/attachments";
import { ClaimButton, PostponeAnswer, RespondButtons } from "@/components/work/respond-actions";
import { ReviewPanel } from "@/components/work/review-panel";
import { TaskCollab } from "@/components/work/task-collab";
import { patchTask } from "@/hooks/use-action";
import { useTask, useWork } from "@/hooks/use-work";
import type { TaskEvent } from "@/lib/queries";
import { qk, type TaskData } from "@/lib/queries";
import { ACTION, FIELD, HISTORY, PAGE, REVIEW, PRIORITY, REPEAT, SECTION, STATUS, TASK_TYPE, TEXT } from "@/lib/th";
import { dueText, formatDay, STATUS_TONE, todayKey, type Status } from "@/lib/work";

const when = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(iso));

function describe(e: TaskEvent, person: (id: string | null) => string): string {
  const status = (v: string | null) => STATUS[v as Status] ?? "-";
  const day = (v: string | null) => (v ? formatDay(v) : TEXT.dueNone);
  const note = e.note ? ` — ${e.note}` : "";
  const map: Record<string, () => string> = {
    created: () => HISTORY.created,
    status: () => HISTORY.status(status(e.from_value), status(e.to_value)),
    owner: () => HISTORY.owner(e.from_value ? person(e.from_value) : STATUS.pool, e.to_value ? person(e.to_value) : STATUS.pool),
    due_date: () => HISTORY.due(day(e.from_value), day(e.to_value)),
    rejected: () => HISTORY.rejected + note,
    postpone_requested: () => HISTORY.postponeRequested(day(e.to_value)) + note,
    postpone_accepted: () => HISTORY.postponeAccepted,
    postpone_declined: () => HISTORY.postponeDeclined,
    postpone_countered: () => HISTORY.postponeCountered(day(e.to_value)),
    deleted: () => HISTORY.deleted,
    restored: () => HISTORY.restored,
    title: () => HISTORY.title(e.from_value ?? "", e.to_value ?? ""),
    description: () => HISTORY.description,
    priority: () => HISTORY.priority(e.to_value === "1" ? PRIORITY[1] : PRIORITY[4]),
    due_time: () => HISTORY.time(e.to_value?.slice(0, 5) ?? HISTORY.noTime),
    deadline: () => HISTORY.deadline(day(e.to_value)),
    labels: () => HISTORY.labels(e.to_value || TEXT.none),
    repeat: () => HISTORY.repeat,
    blocked: () => (e.to_value === "true" ? HISTORY.blockedOn : HISTORY.blockedOff),
    reviewer: () => (e.to_value ? HISTORY.reviewer(person(e.to_value)) : HISTORY.reviewerRemoved),
    approved: () => HISTORY.approved + (e.to_value ? REVIEW.round(e.to_value) : "") + note,
    changes_requested: () => HISTORY.changes + (e.to_value ? REVIEW.round(e.to_value) : "") + note,
    item_added: () => HISTORY.itemAdded + note,
    item_removed: () => HISTORY.itemRemoved + note,
    item_done: () => HISTORY.itemDone + note,
    item_undone: () => HISTORY.itemUndone + note,
    item_renamed: () => HISTORY.itemRenamed + note,
    file_added: () => HISTORY.fileAdded + note,
    file_removed: () => HISTORY.fileRemoved + note,
    part_done: () => HISTORY.partDone,
    part_undone: () => HISTORY.partUndone,
    repeated: () => HISTORY.repeated(day(e.to_value)),
    note: () => HISTORY.sharedNote,
    coordinator_request: () => HISTORY.coordinatorRequest,
  };
  return map[e.type]?.() ?? e.type;
}

/** รายละเอียดงาน (M2 / แผงขวาของ D1) — ข้อมูลจาก TanStack Query อัปเดตสดเมื่อมีคนแก้ */
export function TaskDetail({ id, panel = false }: { id: string; panel?: boolean }) {
  const work = useWork();
  const data = useTask(id);
  const { me, projects, members, names, colors, tasks, participants, progress } = work;
  const task = data.task;
  const today = todayKey();
  const person = (uid: string | null) => (uid ? (uid === me ? FIELD.me : (names[uid] ?? TEXT.formerMember)) : "-");

  if (!task) return <p className="text-sm">{TEXT.noResults}</p>;
  if (task.deleted_at) {
    return (
      <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
        <p className="text-[15px] font-semibold">{TEXT.deletedTask(task.title)}</p>
        <ActionButton action={restoreTask} values={{ id }}>{ACTION.undo}</ActionButton>
      </section>
    );
  }

  const project = projects.find((p) => p.id === task.project_id);
  const team = members.filter((m) => m.team_id === project?.team_id);
  const shared = task.task_type !== "single";
  const answering = task.status === "pending" && task.owner_id === me;
  const assigner = task.status === "pending" && task.assigned_by === me && task.proposed_due_date;
  const changes = data.events.findLast((e) => e.type === "changes_requested");
  const tone = STATUS_TONE[task.status];
  const doneLabel = task.reviewer_id && task.status !== "done" ? "review" : "done";
  const options = (list: typeof team, extra?: { value: string; label: string }) => [
    ...(extra ? [extra] : []),
    ...list.map((m) => ({ value: m.user_id, label: m.user_id === me ? FIELD.me : m.name })),
  ];

  return (
    <>
      {panel ? null : null}
      <header className="flex flex-col gap-1">
        <h1 className="break-words text-[26px] font-bold leading-9">{task.title}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`size-2.5 rounded-full ${tone.rail}`} />
          <span className={`font-semibold ${tone.text}`}>{answering ? TEXT.waitingForYou : STATUS[task.status]}</span>
          <span className="text-ink-2">· {dueText(task, today)}</span>
          {task.is_blocked ? <span className="font-semibold text-danger">· {TEXT.blocked}</span> : null}
          {shared ? <span className="rounded-full bg-brand-soft px-2 text-[12px] font-semibold text-brand">{TEXT.sharedBanner(TASK_TYPE[task.task_type])}</span> : null}
        </p>
        {task.parent_id ? <Link href={`/task/${task.parent_id}`} className="text-[13px] text-brand underline">{PAGE.task.parent}</Link> : null}
      </header>

      {answering ? (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <p className="text-[15px] font-semibold">{TEXT.assignedThis(person(task.assigned_by))}</p>
          <RespondButtons id={id} today={today} />
        </section>
      ) : null}
      {assigner ? (
        <section className="flex flex-col gap-2 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <p className="text-[15px] font-semibold">{TEXT.askedPostpone(person(task.owner_id), formatDay(task.proposed_due_date!))}</p>
          <PostponeAnswer id={id} />
        </section>
      ) : null}
      {task.status === "review" && task.reviewer_id === me ? (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-attention bg-pending-soft p-4">
          <p className="text-[15px] font-semibold">{TEXT.waitingReview}</p>
          <ReviewPanel
            id={id}
            round={data.events.filter((e) => e.type === "changes_requested").length + 1}
            sentBy={person(task.owner_id)}
            sentAt={(() => {
              const sent = data.events.findLast((e) => e.type === "status" && e.to_value === "review");
              return sent ? new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(sent.created_at)) : null;
            })()}
            checklist={data.items.length ? { done: data.items.filter((i) => i.done).length, total: data.items.length } : undefined}
            files={data.files.length}
          />
        </section>
      ) : null}
      {changes && task.status === "doing" ? (
        <p className="rounded-2xl border-2 border-attention bg-pending-soft p-4 text-sm">
          <span className="font-semibold">{TEXT.changesBy(person(changes.actor_id))}</span> {changes.note}
        </p>
      ) : null}

      <dl className={groupClass}>
        {[
          [shared ? TEXT.coordinator : TEXT.owner, task.owner_id ? person(task.owner_id) : TEXT.poolOwner],
          [TEXT.assignedByLabel, person(task.assigned_by)],
          [TEXT.reviewerLabel, task.reviewer_id ? person(task.reviewer_id) : TEXT.none],
          [TEXT.projectLabel, project?.name ?? TEXT.archived],
        ].map(([label, value]) => (
          <div key={label} className={`${rowClass} flex justify-between gap-3 text-sm`}>
            <dt className="text-ink-2">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      {task.status === "pool" ? <ClaimButton id={id} me={me} /> : null}

      {task.owner_id && task.status !== "pending" ? (
        <div className="grid grid-cols-3 gap-2">
          {(["todo", "doing", doneLabel] as const).map((s) => (
            <ActionButton
              key={s}
              action={setStatus}
              values={{ id, status: s }}
              variant={task.status === s ? "default" : "secondary"}
              pressed={task.status === s}
              optimistic={(qc) => patchTask(qc, id, { status: s })}
            >
              {s === "review" && task.status !== "review" ? ACTION.sendReview : STATUS[s]}
            </ActionButton>
          ))}
        </div>
      ) : null}

      {task.status !== "done" ? (
        <>
          <ZForm
            key={`a-${task.owner_id}`}
            schema="assign"
            action={assignTask}
            hidden={{ id }}
            layout="inline"
            defaults={{ ownerId: task.owner_id ?? "" }}
            fields={[{ name: "ownerId", label: FIELD.assignTo, type: "select", hideLabel: true, options: options(team, { value: "", label: FIELD.pool }) }]}
            submit={ACTION.assign}
            variant="secondary"
          />
          <ZForm
            key={`r-${task.owner_id}-${task.reviewer_id}`}
            schema="reviewer"
            action={setReviewer}
            hidden={{ id }}
            layout="inline"
            defaults={{ reviewerId: task.reviewer_id ?? "" }}
            fields={[{ name: "reviewerId", label: FIELD.reviewer, type: "select", hideLabel: true, options: options(team.filter((m) => m.user_id !== task.owner_id), { value: "", label: FIELD.noReviewer }) }]}
            submit={ACTION.setReviewer}
            variant="secondary"
          />
        </>
      ) : null}

      <TaskCollab
        task={task}
        me={me}
        team={team}
        names={names}
        colors={colors}
        participants={participants.filter((p) => p.task_id === id)}
        subtasks={tasks.filter((t) => t.parent_id === id)}
        childProgress={progress}
        project={project}
        polls={data.polls}
        watching={data.watching}
        today={today}
      />

      <section className="flex flex-col gap-2">
        <h2 className={`${sectionTitleClass} flex justify-between`}>
          {task.task_type === "split" ? SECTION.checklist : SECTION.subtasks}
          {data.items.length ? <span className="text-[13px] font-normal text-ink-2">{SECTION.of(data.items.filter((i) => i.done).length, data.items.length)}</span> : null}
        </h2>
        <div className={groupClass}>
          {data.items.map((item) => (
            <div key={item.id} className="flex items-center gap-1 bg-surface pr-2">
              <ActionButton
                action={toggleItem}
                values={{ itemId: item.id, done: String(!item.done) }}
                variant="ghost"
                pressed={item.done}
                className="min-h-12 flex-1 justify-start gap-3 rounded-none px-4 text-left font-normal"
                optimistic={(qc) =>
                  qc.setQueryData<TaskData>(qk.task(id), (d) => (d ? { ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)) } : d))
                }
              >
                <span aria-hidden="true" className={`flex size-[22px] shrink-0 items-center justify-center rounded-md text-sm text-white ${item.done ? "bg-done" : "border-2 border-line"}`}>
                  {item.done ? "✓" : ""}
                </span>
                <span className={`min-w-0 whitespace-normal break-words ${item.done ? "text-ink-3 line-through" : ""}`}>{item.title}</span>
              </ActionButton>
              <ActionButton action={removeItem} values={{ itemId: item.id }} variant="ghost" size="icon" label={TEXT.removeItem(item.title)} className="text-ink-3">
                ×
              </ActionButton>
            </div>
          ))}
        </div>
        <ZForm
          schema="addItem"
          action={addItem}
          hidden={{ id }}
          layout="inline"
          reset
          fields={[{ name: "title", label: FIELD.subtask, placeholder: FIELD.subtask, hideLabel: true, maxLength: 200 }]}
          submit={ACTION.add}
          variant="secondary"
        />
      </section>

      <Attachments taskId={id} files={data.files} />

      <details className="rounded-2xl bg-surface p-4">
        <summary className="cursor-pointer text-base font-bold">{SECTION.editDetails}</summary>
        <div className="mt-3">
          <ZForm
            key={JSON.stringify(task)}
            schema="updateTask"
            action={updateTask}
            layout="grid"
            hidden={{
              id,
              // ค่าก่อนแก้ — เซิร์ฟเวอร์ส่งเฉพาะช่องที่เปลี่ยน จะได้ไม่ทับช่องที่คนอื่นเพิ่งแก้
              orig_title: task.title,
              orig_description: task.description,
              orig_due_date: task.due_date ?? "",
              orig_due_time: task.due_time?.slice(0, 5) ?? "",
              orig_deadline: task.deadline ?? "",
              orig_priority: String(task.priority),
              orig_repeat: task.repeat ?? "",
              orig_labels: task.labels.join(", "),
              orig_is_blocked: String(task.is_blocked),
            }}
            defaults={{
              title: task.title,
              description: task.description,
              due_date: task.due_date ?? "",
              due_time: task.due_time?.slice(0, 5) ?? "",
              deadline: task.deadline ?? "",
              priority: String(task.priority),
              repeat: task.repeat ?? "",
              labels: task.labels.join(", "),
              is_blocked: task.is_blocked,
            }}
            fields={[
              { name: "title", label: FIELD.title, className: "sm:col-span-2", maxLength: 200 },
              { name: "description", label: FIELD.description, type: "textarea", rows: 4, className: "sm:col-span-2", maxLength: 5000 },
              { name: "due_date", label: FIELD.due, type: "date" },
              { name: "due_time", label: FIELD.time, type: "time" },
              { name: "deadline", label: FIELD.deadline, type: "date" },
              { name: "priority", label: FIELD.priority, type: "select", options: Object.entries(PRIORITY).reverse().map(([value, label]) => ({ value, label })) },
              { name: "repeat", label: FIELD.repeat, type: "select", options: [{ value: "", label: FIELD.noRepeat }, ...Object.entries(REPEAT).map(([value, label]) => ({ value, label }))] },
              { name: "labels", label: FIELD.labels, maxLength: 400 },
              { name: "is_blocked", label: FIELD.blocked, type: "checkbox", className: "sm:col-span-2" },
            ]}
            submit={ACTION.save}
          />
        </div>
      </details>

      {task.description ? <p className="whitespace-pre-wrap rounded-2xl bg-surface p-4 text-sm">{task.description}</p> : null}

      <section className="flex flex-col gap-2">
        <h2 className={sectionTitleClass}>{SECTION.comments}</h2>
        {data.comments.map((c) => (
          <div key={c.id} className="flex gap-2.5 rounded-[12px] bg-surface p-3">
            <Avatar name={person(c.author_id)} color={colors[c.author_id ?? ""]} />
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-ink-2">{person(c.author_id)} · {when(c.created_at)}</p>
              <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
            </div>
          </div>
        ))}
        <ZForm
          schema="comment"
          action={addComment}
          hidden={{ id }}
          layout="inline"
          reset
          fields={[{ name: "body", label: FIELD.comment, placeholder: FIELD.comment, hideLabel: true, maxLength: 2000 }]}
          submit={ACTION.send}
        />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className={sectionTitleClass}>{SECTION.history}</h2>
        <ul className="flex flex-col gap-1 text-[13px] text-ink-2">
          {data.events.map((e) => (
            <li key={e.id}>
              {when(e.created_at)} · <span className="font-semibold">{e.actor_id ? person(e.actor_id) : TEXT.system}</span> {describe(e, person)}
            </li>
          ))}
        </ul>
      </section>

      <ActionButton action={deleteTask} values={{ id }} variant="secondary" className="self-start text-destructive" optimistic={(qc) => patchTask(qc, id, { deleted_at: new Date().toISOString() })}>
        {ACTION.deleteTask}
      </ActionButton>
    </>
  );
}
