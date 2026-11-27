import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
  addComment,
  answerPostpone,
  assignTask,
  claimTask,
  deleteTask,
  respondTask,
  restoreTask,
  setStatus,
  updateTask,
} from "@/app/work/actions";
import { ActionForm, buttonClass, dangerButtonClass, inputClass, secondaryButtonClass } from "@/components/form-ui";
import { Paper } from "@/components/paper";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { REPEATS } from "@/lib/tasks";
import { createClient } from "@/lib/supabase/server";
import {
  dueText,
  formatDay,
  PRIORITY_LABEL,
  REPEAT_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  todayKey,
  type Status,
  type TeamTask,
} from "@/lib/work";
import { loadWork } from "@/lib/work-data";

export const metadata = { title: "รายละเอียดงาน | Calender" };

export default function TaskPage(props: PageProps<"/task/[id]">) {
  return (
    <Paper>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-[18px]">
        <Link href="/my" className="text-[13px] text-ink-2 hover:text-brand">← งานของฉัน</Link>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-subtle" />}>
          <Detail params={props.params} />
        </Suspense>
      </div>
    </Paper>
  );
}

type Event = { id: string; actor_id: string | null; type: string; from_value: string | null; to_value: string | null; note: string | null; created_at: string };
type Comment = { id: string; author_id: string | null; body: string; created_at: string };

const when = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(iso));

function describe(event: Event, names: Record<string, string>): string {
  const person = (id: string | null) => (id ? (names[id] ?? "อดีตสมาชิก") : "กองกลาง");
  const status = (value: string | null) => STATUS_LABEL[value as Status] ?? "-";
  const day = (value: string | null) => (value ? formatDay(value) : "ไม่มีกำหนด");
  const note = event.note ? ` — ${event.note}` : "";
  switch (event.type) {
    case "created":
      return "สร้างงาน";
    case "status":
      return `สถานะ ${status(event.from_value)} → ${status(event.to_value)}`;
    case "owner":
      return `ผู้รับผิดชอบ ${person(event.from_value)} → ${person(event.to_value)}`;
    case "due_date":
      return `วันครบกำหนด ${day(event.from_value)} → ${day(event.to_value)}`;
    case "rejected":
      return `ปฏิเสธงาน${note}`;
    case "postpone_requested":
      return `ขอเลื่อนเป็น ${day(event.to_value)}${note}`;
    case "postpone_accepted":
      return "ตกลงให้เลื่อน";
    case "postpone_declined":
      return "ยังไม่ให้เลื่อน";
    case "postpone_countered":
      return `เสนอวันอื่น ${day(event.to_value)}`;
    case "deleted":
      return "ลบงาน";
    case "restored":
      return "กู้คืนงาน";
    case "title":
      return `เปลี่ยนชื่อ "${event.from_value}" → "${event.to_value}"`;
    case "description":
      return "แก้รายละเอียด";
    case "priority":
      return `ความสำคัญ → ${event.to_value === "1" ? "สูง" : "ปกติ"}`;
    case "due_time":
      return `เวลา → ${event.to_value?.slice(0, 5) ?? "ไม่ระบุ"}`;
    case "deadline":
      return `เดดไลน์ → ${day(event.to_value)}`;
    case "labels":
      return `ป้ายกำกับ → ${event.to_value || "ไม่มี"}`;
    case "repeat":
      return "เปลี่ยนการทำซ้ำ";
    case "blocked":
      return event.to_value === "true" ? "ติดธงติดขัด" : "เอาธงติดขัดออก";
    case "repeated":
      return `ทำเสร็จหนึ่งรอบ รอบต่อไป ${day(event.to_value)}`;
    default:
      return event.type;
  }
}

async function Detail({ params }: { params: PageProps<"/task/[id]">["params"] }) {
  const { id } = await params;
  const { user, projects, members, names } = await loadWork();
  const supabase = await createClient();
  // อ่านตรงจากฐานข้อมูล เพราะงานเก่าหรือโปรเจกต์ที่เก็บเข้าคลังไม่อยู่ในรายการรวม
  const found = await supabase.from("tasks").select("*").eq("id", id).maybeSingle();
  if (!found.data) notFound();
  const task = found.data as TeamTask;

  const [events, comments] = await Promise.all([
    supabase.from("task_events").select("*").eq("task_id", id).order("created_at"),
    supabase.from("comments").select("id, author_id, body, created_at").eq("task_id", id).order("created_at"),
  ]);
  if (events.error || comments.error) throw new Error("โหลดประวัติงานไม่สำเร็จ");

  const project = projects.find((p) => p.id === task.project_id);
  const team = members.filter((m) => m.team_id === project?.team_id);
  const mineToAnswer = task.status === "pending" && task.owner_id === user.id;
  const iAssigned = task.status === "pending" && task.assigned_by === user.id;
  const person = (uid: string | null) => (uid ? (names[uid] ?? "อดีตสมาชิก") : "-");
  const idField = <input type="hidden" name="id" value={task.id} />;
  const field = "flex flex-col gap-1 text-[13px] font-medium text-ink-2";
  const today = todayKey();

  if (task.deleted_at) {
    return (
      <section className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
        <p className="text-[15px] font-semibold">ลบงาน &quot;{task.title}&quot; แล้ว</p>
        <ActionForm action={restoreTask}>
          {idField}
          <button type="submit" className={buttonClass}>เลิกทำ</button>
        </ActionForm>
      </section>
    );
  }

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="break-words text-[26px] font-bold leading-9">{task.title}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`size-2.5 rounded-full ${STATUS_TONE[task.status].rail}`} />
          <span className={`font-semibold ${STATUS_TONE[task.status].text}`}>{mineToAnswer ? "รอคุณตอบรับ" : STATUS_LABEL[task.status]}</span>
          <span className="text-ink-2">· {dueText(task, today)}</span>
          {task.is_blocked ? <span className="font-semibold text-danger">· ติดขัด</span> : null}
        </p>
      </header>

      <dl className={groupClass}>
        {[
          ["ผู้รับผิดชอบ", task.owner_id ? person(task.owner_id) : "ยังไม่มี (กองกลาง)"],
          ["มอบหมายโดย", person(task.assigned_by)],
          ["โปรเจกต์", project?.name ?? "เก็บเข้าคลังแล้ว"],
        ].map(([label, value]) => (
          <div key={label} className={`${rowClass} flex justify-between gap-3 text-sm`}>
            <dt className="text-ink-2">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      {mineToAnswer ? (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-attention bg-surface p-4">
          <ActionForm action={respondTask}>
            {idField}
            <input type="hidden" name="action" value="accept" />
            <button type="submit" className={`${buttonClass} w-full`}>รับงาน</button>
          </ActionForm>
          <ActionForm action={respondTask} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            {idField}
            <input type="hidden" name="action" value="postpone" />
            <label className={`${field} flex-1`}>
              ขอเลื่อนเป็นวันที่
              <input type="date" name="date" required min={today} defaultValue={task.proposed_due_date ?? ""} className={inputClass} />
            </label>
            <label className={`${field} flex-1`}>
              เหตุผลสั้นๆ
              <input name="reason" required maxLength={500} className={inputClass} />
            </label>
            <button type="submit" className={secondaryButtonClass}>ขอเลื่อน</button>
          </ActionForm>
          <ActionForm action={respondTask} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            {idField}
            <input type="hidden" name="action" value="reject" />
            <label className={`${field} flex-1`}>
              เหตุผลที่ปฏิเสธ
              <input name="reason" required maxLength={500} className={inputClass} />
            </label>
            <button type="submit" className={dangerButtonClass}>ปฏิเสธ</button>
          </ActionForm>
        </section>
      ) : null}

      {iAssigned && task.proposed_due_date ? (
        <section className="flex flex-col gap-2 rounded-2xl border-2 border-attention bg-surface p-4">
          <p className="text-[15px] font-semibold">{person(task.owner_id)} ขอเลื่อนเป็น {formatDay(task.proposed_due_date)}</p>
          <div className="flex flex-col gap-2">
            <ActionForm action={answerPostpone}>
              <input type="hidden" name="id" value={task.id} />
              <input type="hidden" name="accept" value="true" />
              <button type="submit" className={buttonClass}>ยอมรับวันใหม่</button>
            </ActionForm>
            <ActionForm action={answerPostpone} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={task.id} />
              <input type="hidden" name="accept" value="false" />
              <input type="date" name="date" required aria-label="วันที่เสนอกลับ" className={`${inputClass} !w-auto`} />
              <button type="submit" className={secondaryButtonClass}>เสนอวันนี้แทน</button>
            </ActionForm>
          </div>
        </section>
      ) : null}

      {task.status === "pool" ? (
        <ActionForm action={claimTask}>
          {idField}
          <button type="submit" className={`${buttonClass} w-full`}>หยิบงานนี้</button>
        </ActionForm>
      ) : null}

      {task.owner_id && task.status !== "pending" ? (
        <ActionForm action={setStatus} className="flex gap-2">
          {idField}
          {(["todo", "doing", "done"] as const).map((s) => (
            <button
              key={s}
              type="submit"
              name="status"
              value={s}
              aria-pressed={task.status === s}
              className={`${task.status === s ? buttonClass : secondaryButtonClass} flex-1`}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </ActionForm>
      ) : null}

      {task.status !== "done" ? (
        <ActionForm key={task.owner_id ?? "pool"} action={assignTask} className="flex gap-2">
          {idField}
          <select name="ownerId" aria-label="มอบหมายให้" defaultValue={task.owner_id ?? ""} className={inputClass}>
            <option value="">กองกลาง</option>
            {team.map((m) => (
              <option key={m.user_id} value={m.user_id}>{m.user_id === user.id ? "ฉัน" : m.name}</option>
            ))}
          </select>
          <button type="submit" className={`${secondaryButtonClass} shrink-0`}>มอบหมาย</button>
        </ActionForm>
      ) : null}

      <details className="rounded-2xl bg-surface p-4">
        <summary className="cursor-pointer text-base font-bold">แก้ไขรายละเอียด</summary>
        {/* key: ให้ช่องกรอกรีเซ็ตตามค่าล่าสุดหลังข้อมูลเปลี่ยน */}
        <div key={JSON.stringify(task)} className="mt-3">
          <ActionForm action={updateTask} className="grid gap-3 sm:grid-cols-2">
            {idField}
            <label className={`${field} sm:col-span-2`}>ชื่องาน<input name="title" required maxLength={200} defaultValue={task.title} className={inputClass} /></label>
            <label className={`${field} sm:col-span-2`}>รายละเอียด<textarea name="description" rows={4} maxLength={5000} defaultValue={task.description} className={`${inputClass} py-2`} /></label>
            <label className={field}>วันครบกำหนด<input type="date" name="due_date" defaultValue={task.due_date ?? ""} className={inputClass} /></label>
            <label className={field}>เวลา<input type="time" name="due_time" defaultValue={task.due_time?.slice(0, 5) ?? ""} className={inputClass} /></label>
            <label className={field}>เดดไลน์<input type="date" name="deadline" defaultValue={task.deadline ?? ""} className={inputClass} /></label>
            <label className={field}>
              ความสำคัญ
              <select name="priority" defaultValue={task.priority} className={inputClass}>
                {Object.entries(PRIORITY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className={field}>
              ทำซ้ำ
              <select name="repeat" defaultValue={task.repeat ?? ""} className={inputClass}>
                <option value="">ไม่ทำซ้ำ</option>
                {REPEATS.map((r) => <option key={r} value={r}>{REPEAT_LABEL[r]}</option>)}
              </select>
            </label>
            <label className={field}>ป้ายกำกับ (คั่นด้วย ,)<input name="labels" defaultValue={task.labels.join(", ")} className={inputClass} /></label>
            <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
              <input type="checkbox" name="is_blocked" defaultChecked={task.is_blocked} className="size-5 accent-brand" />
              ติดขัด ต้องการให้ทีมเห็น
            </label>
            <button type="submit" className={`${buttonClass} sm:col-span-2`}>บันทึก</button>
          </ActionForm>
        </div>
      </details>

      {task.description ? <p className="whitespace-pre-wrap rounded-2xl bg-surface p-4 text-sm">{task.description}</p> : null}

      <section className="flex flex-col gap-2">
        <h2 className={sectionTitleClass}>คอมเมนต์</h2>
        {(comments.data as Comment[]).map((c) => (
          <div key={c.id} className="flex gap-2.5 rounded-[12px] bg-surface p-3">
            <Avatar name={person(c.author_id)} seed={c.author_id ?? c.id} />
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-ink-2">{person(c.author_id)} · {when(c.created_at)}</p>
              <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
            </div>
          </div>
        ))}
        <ActionForm key={comments.data.length} action={addComment} className="flex gap-2">
          {idField}
          <input name="body" required maxLength={2000} aria-label="คอมเมนต์" placeholder="เขียนคอมเมนต์" className={inputClass} />
          <button type="submit" className={`${buttonClass} shrink-0`}>ส่ง</button>
        </ActionForm>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className={sectionTitleClass}>ประวัติ</h2>
        <ul className="flex flex-col gap-1 text-[13px] text-ink-2">
          {(events.data as Event[]).map((e) => (
            <li key={e.id}>
              {when(e.created_at)} · <span className="font-semibold">{e.actor_id ? person(e.actor_id) : "ระบบ"}</span> {describe(e, names)}
            </li>
          ))}
        </ul>
      </section>

      <ActionForm action={deleteTask}>
        {idField}
        <button type="submit" className={dangerButtonClass}>ลบงาน</button>
      </ActionForm>
    </>
  );
}
