import {
  addPollOption,
  askHelp,
  nudge,
  setParticipant,
  toggleMyPart,
  toggleVote,
  toggleWatch,
} from "@/app/work/actions";
import { ActionForm } from "@/components/form-ui";
import { buttonClass, inputClass, secondaryButtonClass } from "@/components/ui-classes";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { NewTaskForm } from "@/components/work/new-task-form";
import { TaskRow } from "@/components/work/task-row";
import { TYPE_LABEL, type Member, type Participant, type TeamTask, type WorkProject } from "@/lib/work";

export const NUDGE_MESSAGES = [
  "ขอเช็กความคืบหน้านิดนึงนะ",
  "งานนี้ใกล้ถึงกำหนดแล้ว ติดอะไรไหม",
  "ถ้าต้องการให้ช่วย บอกได้เลยนะ",
];

type Poll = { id: string; starts_at: string; votes: string[] };

const pollTime = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(iso));

/** ส่วนงานร่วม ผู้ช่วย โพล สะกิด ขอช่วย และติดตาม ในหน้ารายละเอียดงาน */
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
  const idField = <input type="hidden" name="id" value={task.id} />;
  const members = participants.filter((p) => p.role === "member");
  const helpers = participants.filter((p) => p.role === "helper");
  const mine = members.find((p) => p.user_id === me);
  const open = task.status !== "done";
  const outsiders = (role: "member" | "helper") =>
    team.filter((m) => !participants.some((p) => p.user_id === m.user_id && (role === "helper" || p.role === "member")) && m.user_id !== task.owner_id);
  const person = (uid: string) => (uid === me ? "ฉัน" : (names[uid] ?? "สมาชิก"));
  const small = `${secondaryButtonClass} !min-h-9 !px-3 !text-[13px]`;

  const addForm = (role: "member" | "helper", label: string) =>
    open && outsiders(role).length ? (
      <ActionForm action={setParticipant} className="flex gap-2">
        {idField}
        <input type="hidden" name="role" value={role} />
        <select name="userId" aria-label={label} className={inputClass}>
          {outsiders(role).map((m) => (
            <option key={m.user_id} value={m.user_id}>{person(m.user_id)}</option>
          ))}
        </select>
        <button type="submit" className={`${secondaryButtonClass} shrink-0`}>{label}</button>
      </ActionForm>
    ) : null;

  return (
    <>
      {task.task_type !== "single" ? (
        <section className="flex flex-col gap-2 rounded-2xl bg-brand-soft p-4">
          <p className="text-[13px] font-semibold text-brand">งานร่วม · {TYPE_LABEL[task.task_type]}</p>
          <p className="text-sm">
            ผู้ประสานงาน: <span className="font-semibold">{task.coordinator_id ? person(task.coordinator_id) : "-"}</span>
            {task.task_type === "split" ? " · งานใหญ่เสร็จเองเมื่องานย่อยครบทุกชิ้น" : " · ผู้ประสานงานเป็นคนปิดงาน"}
          </p>
        </section>
      ) : null}

      {task.task_type === "split" ? (
        <section className="flex flex-col gap-2">
          <h2 className={`${sectionTitleClass} flex justify-between`}>
            งานย่อยของแต่ละคน
            <span className="text-[13px] font-normal text-ink-2">
              {subtasks.filter((c) => c.status === "done").length}/{subtasks.length}
            </span>
          </h2>
          <div className={groupClass}>
            {subtasks.map((c) => (
              <TaskRow key={c.id} task={c} today={today} names={names} colors={colors} progress={childProgress[c.id]} />
            ))}
          </div>
          {open && project ? <NewTaskForm projects={[project]} members={team} me={me} defaultOwner="me" parentId={task.id} /> : null}
        </section>
      ) : null}

      {task.task_type === "together" || task.task_type === "checklist" ? (
        <section className="flex flex-col gap-2">
          <h2 className={`${sectionTitleClass} flex justify-between`}>
            คนร่วมทำ
            {task.task_type === "checklist" ? (
              <span className="text-[13px] font-normal text-ink-2">ทำแล้ว {members.filter((m) => m.done).length}/{members.length}</span>
            ) : null}
          </h2>
          <div className={groupClass}>
            {members.map((m) => (
              <div key={m.user_id} className={`${rowClass} flex items-center gap-3`}>
                <Avatar name={names[m.user_id] ?? "?"} color={colors[m.user_id]} />
                <span className="min-w-0 flex-1 text-[15px] font-semibold">{person(m.user_id)}</span>
                {task.task_type === "checklist" ? (
                  <span className={`text-[13px] font-semibold ${m.done ? "text-done" : "text-pending"}`}>{m.done ? "ทำแล้ว" : "ยังไม่ได้ทำ"}</span>
                ) : null}
                {open && m.user_id !== task.coordinator_id ? (
                  <ActionForm action={setParticipant}>
                    {idField}
                    <input type="hidden" name="userId" value={m.user_id} />
                    <input type="hidden" name="role" value="" />
                    <button type="submit" aria-label={`เอา ${person(m.user_id)} ออก`} className="size-11 rounded-full text-ink-3 hover:bg-subtle">×</button>
                  </ActionForm>
                ) : null}
              </div>
            ))}
          </div>
          {task.task_type === "checklist" && mine && open ? (
            <ActionForm action={toggleMyPart}>
              {idField}
              <button type="submit" className={`${mine.done ? secondaryButtonClass : buttonClass} w-full`}>
                {mine.done ? "ยกเลิกติ๊กส่วนของฉัน" : "ส่วนของฉันเสร็จแล้ว"}
              </button>
            </ActionForm>
          ) : null}
          {addForm("member", "เพิ่มคนร่วมทำ")}
        </section>
      ) : null}

      {task.task_type === "together" ? (
        <section className="flex flex-col gap-2">
          <h2 className={sectionTitleClass}>โหวตวันเวลานัด</h2>
          <div className={groupClass}>
            {polls.map((o) => {
              const voted = o.votes.includes(me);
              return (
                <div key={o.id} className={`${rowClass} flex items-center gap-3`}>
                  <span className="min-w-0 flex-1 text-[15px]">
                    {pollTime(o.starts_at)}
                    <span className="block text-[12px] text-ink-2">{o.votes.length ? o.votes.map(person).join(", ") : "ยังไม่มีคนเลือก"}</span>
                  </span>
                  {open ? (
                    <ActionForm action={toggleVote}>
                      <input type="hidden" name="optionId" value={o.id} />
                      <input type="hidden" name="voted" value={String(voted)} />
                      <button type="submit" aria-pressed={voted} className={voted ? `${buttonClass} !min-h-9 !px-3 !text-[13px]` : small}>
                        {voted ? "ว่าง ✓" : "ฉันว่าง"}
                      </button>
                    </ActionForm>
                  ) : null}
                </div>
              );
            })}
          </div>
          {open ? (
            <ActionForm key={polls.length} action={addPollOption} className="flex gap-2">
              {idField}
              <input type="datetime-local" name="startsAt" required aria-label="วันเวลาที่เสนอ" className={inputClass} />
              <button type="submit" className={`${secondaryButtonClass} shrink-0`}>เสนอเวลา</button>
            </ActionForm>
          ) : null}
          <p className="text-[13px] text-ink-2">บันทึกร่วม: ใช้ช่อง “รายละเอียด” ในแก้ไขรายละเอียด ทุกคนแก้ได้</p>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className={sectionTitleClass}>ผู้ช่วย</h2>
        {helpers.length ? (
          <div className="flex flex-wrap gap-2">
            {helpers.map((h) => (
              <span key={h.user_id} className="flex items-center gap-1 rounded-full bg-surface pl-3 text-sm font-semibold">
                {person(h.user_id)}
                {open ? (
                  <ActionForm action={setParticipant}>
                    {idField}
                    <input type="hidden" name="userId" value={h.user_id} />
                    <input type="hidden" name="role" value="" />
                    <button type="submit" aria-label={`เอา ${person(h.user_id)} ออกจากผู้ช่วย`} className="size-9 rounded-full text-ink-3">×</button>
                  </ActionForm>
                ) : null}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[13px] text-ink-2">ยังไม่มีผู้ช่วย</p>
        )}
        {addForm("helper", "เพิ่มผู้ช่วย")}
      </section>

      {open ? (
        <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
          {task.owner_id && task.owner_id !== me ? (
            <ActionForm action={nudge} className="flex flex-col gap-2 sm:flex-row">
              {idField}
              <select name="message" aria-label={`ข้อความถึง ${person(task.owner_id)}`} className={inputClass}>
                {NUDGE_MESSAGES.map((m) => <option key={m}>{m}</option>)}
              </select>
              <button type="submit" className={`${secondaryButtonClass} shrink-0`}>สะกิด {person(task.owner_id)}</button>
            </ActionForm>
          ) : null}
          <ActionForm action={askHelp} className="flex flex-col gap-2 sm:flex-row">
            {idField}
            <input name="note" required maxLength={1000} aria-label="ต้องการให้ช่วยอะไร" placeholder="ต้องการให้ช่วยอะไร" className={inputClass} />
            <select name="targetId" aria-label="ขอจากใคร" className={`${inputClass} sm:w-auto`}>
              <option value="">ทั้งทีม</option>
              {team.filter((m) => m.user_id !== me).map((m) => <option key={m.user_id} value={m.user_id}>{m.name}</option>)}
            </select>
            <button type="submit" className={`${secondaryButtonClass} shrink-0`}>ขอความช่วยเหลือ</button>
          </ActionForm>
          <ActionForm action={toggleWatch}>
            {idField}
            <input type="hidden" name="watching" value={String(watching)} />
            <button type="submit" aria-pressed={watching} className={`${secondaryButtonClass} w-full`}>
              {watching ? "กำลังติดตาม · เลิกติดตาม" : "ติดตามงานนี้"}
            </button>
          </ActionForm>
        </section>
      ) : null}
    </>
  );
}
