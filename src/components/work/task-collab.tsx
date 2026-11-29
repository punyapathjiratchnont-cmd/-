"use client";

import { addPollOption, askHelp, nudge, requestCoordinator, setParticipant, setSharedNote, toggleMyPart, toggleVote, toggleWatch } from "@/app/work/actions";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { ActionButton, ZForm } from "@/components/zform";
import { NewTaskForm } from "@/components/work/new-task-form";
import { TaskRow } from "@/components/work/task-row";
import type { Poll } from "@/lib/queries";
import { ACTION, FIELD, NUDGE_MESSAGES, SECTION, TASK_TYPE, TEXT } from "@/lib/th";
import type { Member, Participant, TeamTask, WorkProject } from "@/lib/work";

const pollTime = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(iso));

/** ส่วนงานร่วม ผู้ช่วย โพล สะกิด ขอช่วย และติดตาม ในรายละเอียดงาน */
export function TaskCollab({
  task,
  me,
  team,
  names,
  colors,
  participants,
  subtasks,
  childProgress,
  project,
  polls,
  watching,
  today,
}: {
  task: TeamTask;
  me: string;
  team: Member[];
  names: Record<string, string>;
  colors: Record<string, string>;
  participants: Participant[];
  subtasks: TeamTask[];
  childProgress: Record<string, { done: number; total: number }>;
  project?: WorkProject;
  polls: Poll[];
  watching: boolean;
  today: string;
}) {
  const id = task.id;
  const members = participants.filter((p) => p.role === "member");
  const helpers = participants.filter((p) => p.role === "helper");
  const mine = members.find((p) => p.user_id === me);
  const open = task.status !== "done";
  // คนที่ไม่ใช่ผู้ประสานงานจัดการได้เฉพาะส่วนของตัวเอง (ฐานข้อมูลบังคับอีกชั้น)
  const coordinator = task.task_type === "single" || task.coordinator_id === me;
  const person = (uid: string) => (uid === me ? FIELD.me : (names[uid] ?? TEXT.member));
  const outsiders = (role: "member" | "helper") =>
    team.filter(
      (m) =>
        (coordinator || m.user_id === me) &&
        m.user_id !== task.owner_id &&
        !participants.some((p) => p.user_id === m.user_id && (role === "helper" || p.role === "member")),
    );

  const addForm = (role: "member" | "helper", label: string) =>
    open && outsiders(role).length ? (
      <ZForm
        key={`${role}-${participants.length}`}
        schema="participant"
        action={setParticipant}
        hidden={{ id, role }}
        layout="inline"
        defaults={{ userId: outsiders(role)[0]?.user_id }}
        fields={[{ name: "userId", label, type: "select", hideLabel: true, options: outsiders(role).map((m) => ({ value: m.user_id, label: person(m.user_id) })) }]}
        submit={label}
        variant="secondary"
      />
    ) : null;

  const remove = (uid: string, label: string) =>
    open && uid !== task.coordinator_id && (coordinator || uid === me) ? (
      <ActionButton action={setParticipant} values={{ id, userId: uid, role: "" }} variant="ghost" size="icon" label={label} className="text-ink-3">
        ×
      </ActionButton>
    ) : null;

  return (
    <>
      {task.task_type !== "single" ? (
        <section className="flex flex-col gap-2 rounded-2xl bg-brand-soft p-4">
          <p className="text-[13px] font-semibold text-brand">{TEXT.sharedBanner(TASK_TYPE[task.task_type])}</p>
          <p className="text-sm">
            {TEXT.coordinator}: <span className="font-semibold">{task.coordinator_id ? person(task.coordinator_id) : "-"}</span>
            {task.task_type === "split" ? TEXT.splitRule : TEXT.coordinatorRule}
          </p>
          {coordinator ? (
            open ? <p className="text-[13px] text-ink-2">{TEXT.handOver}</p> : null
          ) : (
            <>
              <p className="text-[13px] text-ink-2">{TEXT.coordinatorOnly}</p>
              {open ? (
                <ActionButton action={requestCoordinator} values={{ id }} variant="secondary" success={TEXT.coordinatorRequested} className="min-h-11 self-start">
                  {TEXT.requestCoordinator}
                </ActionButton>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      {task.task_type === "split" ? (
        <section className="flex flex-col gap-2">
          <h2 className={`${sectionTitleClass} flex justify-between`}>
            {SECTION.splitParts}
            <span className="text-[13px] font-normal text-ink-2">{subtasks.filter((c) => c.status === "done").length}/{subtasks.length}</span>
          </h2>
          <div className={groupClass}>
            {subtasks.map((c) => <TaskRow key={c.id} task={c} today={today} names={names} colors={colors} progress={childProgress[c.id]} me={me} />)}
          </div>
          {open && project && coordinator ? <NewTaskForm projects={[project]} members={team} me={me} defaultOwner="me" parentId={id} /> : null}
        </section>
      ) : null}

      {task.task_type === "together" || task.task_type === "checklist" ? (
        <section className="flex flex-col gap-2">
          <h2 className={`${sectionTitleClass} flex justify-between`}>
            {SECTION.members}
            {task.task_type === "checklist" ? <span className="text-[13px] font-normal text-ink-2">{TEXT.partsDone(members.filter((m) => m.done).length, members.length)}</span> : null}
          </h2>
          <div className={groupClass}>
            {members.map((m) => (
              <div key={m.user_id} className={`${rowClass} flex items-center gap-3`}>
                <Avatar name={names[m.user_id] ?? "?"} color={colors[m.user_id]} />
                <span className="min-w-0 flex-1 text-[15px] font-semibold">{person(m.user_id)}</span>
                {task.task_type === "checklist" ? (
                  <span className={`text-[13px] font-semibold ${m.done ? "text-done" : "text-pending"}`}>{m.done ? TEXT.partDone : TEXT.partNotDone}</span>
                ) : null}
                {remove(m.user_id, TEXT.removePerson(person(m.user_id)))}
              </div>
            ))}
          </div>
          {task.task_type === "checklist" && mine && open ? (
            <ActionButton action={toggleMyPart} values={{ id }} variant={mine.done ? "secondary" : "default"}>
              {mine.done ? ACTION.myPartUndo : ACTION.myPartDone}
            </ActionButton>
          ) : null}
          {addForm("member", ACTION.addMember)}
        </section>
      ) : null}

      {task.task_type === "together" ? (
        <section className="flex flex-col gap-2">
          <h2 className={sectionTitleClass}>{SECTION.poll}</h2>
          <div className={groupClass}>
            {polls.map((o) => {
              const voted = o.votes.includes(me);
              return (
                <div key={o.id} className={`${rowClass} flex items-center gap-3`}>
                  <span className="min-w-0 flex-1 text-[15px]">
                    {pollTime(o.starts_at)}
                    <span className="block text-[12px] text-ink-2">{o.votes.length ? o.votes.map(person).join(", ") : TEXT.noVotes}</span>
                  </span>
                  {open ? (
                    <ActionButton action={toggleVote} values={{ optionId: o.id, voted: String(voted) }} size="sm" variant={voted ? "default" : "secondary"} pressed={voted}>
                      {voted ? ACTION.voted : ACTION.vote}
                    </ActionButton>
                  ) : null}
                </div>
              );
            })}
          </div>
          {open ? (
            <ZForm
              schema="pollOption"
              action={addPollOption}
              hidden={{ id }}
              layout="inline"
              reset
              fields={[{ name: "startsAt", label: FIELD.pollTime, type: "datetime-local", hideLabel: true }]}
              submit={ACTION.proposeTime}
              variant="secondary"
            />
          ) : null}
          <h2 className={sectionTitleClass}>{TEXT.sharedNotes}</h2>
          {coordinator || participants.some((p) => p.user_id === me) ? (
            <ZForm
              key={task.shared_note ?? ""}
              schema="sharedNote"
              action={setSharedNote}
              hidden={{ id }}
              defaults={{ note: task.shared_note ?? "" }}
              fields={[{ name: "note", label: TEXT.sharedNotes, type: "textarea", rows: 5, hideLabel: true, maxLength: 5000, placeholder: TEXT.sharedNotesPlaceholder, hint: TEXT.sharedNotesHint }]}
              submit={TEXT.saveNote}
              variant="secondary"
            />
          ) : (
            <p className="whitespace-pre-wrap text-[15px]">{task.shared_note || "-"}</p>
          )}
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className={sectionTitleClass}>{SECTION.helpers}</h2>
        {helpers.length ? (
          <div className="flex flex-wrap gap-2">
            {helpers.map((h) => (
              <span key={h.user_id} className="flex items-center gap-1 rounded-full bg-surface pl-3 text-sm font-semibold">
                {person(h.user_id)}
                {remove(h.user_id, TEXT.removeHelper(person(h.user_id)))}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[13px] text-ink-2">{TEXT.noHelpers}</p>
        )}
        {addForm("helper", ACTION.addHelper)}
      </section>

      {open ? (
        <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
          {task.owner_id && task.owner_id !== me ? (
            <ZForm
              schema="nudge"
              action={nudge}
              hidden={{ id }}
              layout="inline"
              defaults={{ message: NUDGE_MESSAGES[0] }}
              fields={[{ name: "message", label: FIELD.nudgeTo(person(task.owner_id)), type: "select", hideLabel: true, options: NUDGE_MESSAGES.map((m) => ({ value: m, label: m })) }]}
              submit={TEXT.nudgeTo(person(task.owner_id))}
              variant="secondary"
            />
          ) : null}
          <ZForm
            schema="askHelp"
            action={askHelp}
            hidden={{ id }}
            layout="inline"
            reset
            defaults={{ targetId: "" }}
            fields={[
              { name: "note", label: FIELD.helpNote, placeholder: FIELD.helpNote, hideLabel: true, maxLength: 1000 },
              { name: "targetId", label: FIELD.helpTarget, type: "select", hideLabel: true, options: [{ value: "", label: FIELD.wholeTeam }, ...team.filter((m) => m.user_id !== me).map((m) => ({ value: m.user_id, label: m.name }))] },
            ]}
            submit={ACTION.askHelp}
            variant="secondary"
          />
          <ActionButton action={toggleWatch} values={{ id, watching: String(watching) }} variant="secondary" pressed={watching}>
            {watching ? ACTION.unwatch : ACTION.watch}
          </ActionButton>
        </section>
      ) : null}
    </>
  );
}
