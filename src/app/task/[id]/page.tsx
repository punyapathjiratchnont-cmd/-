import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
  addComment,
  addItem,
  answerPostpone,
  assignTask,
  claimTask,
  deleteTask,
  removeItem,
  respondTask,
  restoreTask,
  reviewTask,
  setReviewer,
  setStatus,
  toggleItem,
  updateTask,
} from "@/app/work/actions";
import { ActionForm, buttonClass, dangerButtonClass, inputClass, secondaryButtonClass } from "@/components/form-ui";
import { Paper } from "@/components/paper";
import { Avatar, groupClass, rowClass, sectionTitleClass } from "@/components/team-ui";
import { Attachments, type Attachment } from "@/components/work/attachments";
import { TaskCollab } from "@/components/work/task-collab";
import { REPEATS } from "@/lib/tasks";
import { createClient } from "@/lib/supabase/server";
import {
  dueText,
  formatDay,
  PRIORITY_LABEL,
  REPEAT_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  TYPE_LABEL,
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
    case "reviewer":
      return event.to_value ? `ผู้ตรวจ → ${person(event.to_value)}` : "เอาผู้ตรวจออก";
    case "approved":
      return "อนุมัติงาน";
    case "changes_requested":
      return `ขอแก้${note}`;
    case "item_added":
      return `เพิ่มงานย่อย${note}`;
    case "item_removed":
      return `ลบงานย่อย${note}`;
    case "item_done":
      return `ติ๊กเสร็จ${note}`;
    case "item_undone":
      return `เอาติ๊กออก${note}`;
    case "item_renamed":
      return `แก้ชื่องานย่อย${note}`;
    case "part_done":
      return "ทำส่วนของตัวเองเสร็จ";
    case "part_undone":
      return "ยกเลิกติ๊กส่วนของตัวเอง";
    case "repeated":
      return `ทำเสร็จหนึ่งรอบ รอบต่อไป ${day(event.to_value)}`;
    default:
      return event.type;
  }
}

async function Detail({ params }: { params: PageProps<"/task/[id]">["params"] }) {
  const { id } = await params;
  const { user, projects, members, names, colors, tasks, participants, progress } = await loadWork(`/task/${id}`);
  const supabase = await createClient();
  // อ่านตรงจากฐานข้อมูล เพราะงานเก่าหรือโปรเจกต์ที่เก็บเข้าคลังไม่อยู่ในรายการรวม
  const found = await supabase.from("tasks").select("*").eq("id", id).maybeSingle();
  if (!found.data) notFound();
  const task = found.data as TeamTask;

  const [events, comments, items, polls, watch] = await Promise.all([
    supabase.from("task_events").select("*").eq("task_id", id).order("created_at"),
    supabase.from("comments").select("id, author_id, body, created_at").eq("task_id", id).order("created_at"),
    supabase.from("checklist_items").select("id, title, done").eq("task_id", id).order("created_at"),
    supabase.from("poll_options").select("id, starts_at, poll_votes(user_id)").eq("task_id", id).order("starts_at"),
    supabase.from("watchers").select("user_id").eq("task_id", id).eq("user_id", user.id).maybeSingle(),
  ]);
  if (events.error || comments.error || items.error || polls.error) throw new Error("โหลดประวัติงานไม่สำเร็จ");

  const project = projects.find((p) => p.id === task.project_id);
  const team = members.filter((m) => m.team_id === project?.team_id);
  const mineToAnswer = task.status === "pending" && task.owner_id === user.id;
  const iAssigned = task.status === "pending" && task.assigned_by === user.id;
  const person = (uid: string | null) => (uid ? (names[uid] ?? "อดีตสมาชิก") : "-");
  const idField = <input type="hidden" name="id" value={task.id} />;
  const field = "flex flex-col gap-1 text-[13px] font-medium text-ink-2";
  const today = todayKey();
  const changeRequest = (events.data as Event[]).findLast((e) => e.type === "changes_requested");

  // ไฟล์แนบ: ชื่อเดิมเข้ารหัสอยู่ในชื่อไฟล์ ลิงก์ดาวน์โหลดใช้ได้ 1 ชั่วโมง
  const stored = await supabase.storage.from("attachments").list(task.id, { limit: 100, sortBy: { column: "created_at", order: "asc" } });
  const objects = (stored.data ?? []).filter((f) => f.id);
  const paths = objects.map((f) => `${task.id}/${f.name}`);
  const signed = paths.length ? await supabase.storage.from("attachments").createSignedUrls(paths, 3600) : { data: [] };
  const files: Attachment[] = objects.map((f, i) => {
    let name = f.name;
    try {
      const encoded = f.name.slice(f.name.indexOf("_") + 1).replace(/-/g, "+").replace(/_/g, "/");
      name = new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
    } catch {}
    return { path: paths[i], name, size: Number(f.metadata?.size ?? 0), url: signed.data?.[i]?.signedUrl ?? null };
  });

  const pollRows = (polls.data as unknown as { id: string; starts_at: string; poll_votes: { user_id: string }[] }[]).map((o) => ({
    id: o.id,
    starts_at: o.starts_at,
    votes: o.poll_votes.map((v) => v.user_id),
  }));
  const isShared = task.task_type !== "single";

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
          {isShared ? <span className="rounded-full bg-brand-soft px-2 text-[12px] font-semibold text-brand">งานร่วม · {TYPE_LABEL[task.task_type]}</span> : null}
        </p>
        {task.parent_id ? <Link href={`/task/${task.parent_id}`} className="text-[13px] text-brand underline">← งานใหญ่</Link> : null}
      </header>

      {changeRequest && task.status === "doing" ? (
        <p className="rounded-2xl border-2 border-attention bg-pending-soft p-4 text-sm">
          <span className="font-semibold">{person(changeRequest.actor_id)} ขอแก้:</span> {changeRequest.note}
        </p>
      ) : null}

      {task.status === "review" && task.reviewer_id === user.id ? (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-attention bg-surface p-4">
          <ActionForm action={reviewTask}>
            {idField}
            <input type="hidden" name="approve" value="true" />
            <button type="submit" className={`${buttonClass} w-full`}>อนุมัติ</button>
          </ActionForm>
          <ActionForm action={reviewTask} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            {idField}
            <input type="hidden" name="approve" value="false" />
            <label className={`${field} flex-1`}>
              ต้องแก้อะไร
              <input name="note" required maxLength={500} className={inputClass} />
            </label>
            <button type="submit" className={secondaryButtonClass}>ขอแก้</button>
          </ActionForm>
        </section>
      ) : null}

      <dl className={groupClass}>
        {[
          [isShared ? "ผู้ประสานงาน" : "ผู้รับผิดชอบ", task.owner_id ? person(task.owner_id) : "ยังไม่มี (กองกลาง)"],
          ["มอบหมายโดย", person(task.assigned_by)],
          ["ผู้ตรวจ", task.reviewer_id ? person(task.reviewer_id) : "ไม่มี"],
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
          {(["todo", "doing", task.reviewer_id && task.status !== "done" ? "review" : "done"] as const).map((s) => (
            <button
              key={s}
              type="submit"
              name="status"
              value={s}
              aria-pressed={task.status === s}
              className={`${task.status === s ? buttonClass : secondaryButtonClass} flex-1`}
            >
              {s === "review" && task.status !== "review" ? "ส่งตรวจ" : STATUS_LABEL[s]}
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

      {task.status !== "done" ? (
        <ActionForm key={`${task.owner_id}-${task.reviewer_id}`} action={setReviewer} className="flex gap-2">
          {idField}
          <select name="reviewerId" aria-label="ผู้ตรวจ" defaultValue={task.reviewer_id ?? ""} className={inputClass}>
            <option value="">ไม่ต้องตรวจ</option>
            {team
              .filter((m) => m.user_id !== task.owner_id)
              .map((m) => (
                <option key={m.user_id} value={m.user_id}>{m.user_id === user.id ? "ฉัน" : m.name}</option>
              ))}
          </select>
          <button type="submit" className={`${secondaryButtonClass} shrink-0`}>ตั้งผู้ตรวจ</button>
        </ActionForm>
      ) : null}

      <TaskCollab
        task={task}
        me={user.id}
        team={team}
        names={names}
        colors={colors}
        participants={participants.filter((p) => p.task_id === task.id)}
        subtasks={tasks.filter((t) => t.parent_id === task.id)}
        childProgress={progress}
        project={project}
        polls={pollRows}
        watching={Boolean(watch.data)}
        today={today}
      />

      <section className="flex flex-col gap-2">
        <h2 className={`${sectionTitleClass} flex justify-between`}>
          {task.task_type === "split" ? "เช็กลิสต์" : "งานย่อย"}
          {items.data.length ? (
            <span className="text-[13px] font-normal text-ink-2">
              {items.data.filter((i) => i.done).length} จาก {items.data.length}
            </span>
          ) : null}
        </h2>
        <div className={groupClass}>
          {items.data.map((item) => (
            <div key={item.id} className="flex items-center gap-1 bg-surface pr-2">
              <div className="min-w-0 flex-1">
                <ActionForm action={toggleItem}>
                  <input type="hidden" name="itemId" value={item.id} />
                  <input type="hidden" name="done" value={String(!item.done)} />
                  <button type="submit" aria-pressed={item.done} className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-[15px]">
                    <span aria-hidden="true" className={`flex size-[22px] shrink-0 items-center justify-center rounded-md text-sm text-white ${item.done ? "bg-done" : "border-2 border-line"}`}>
                      {item.done ? "✓" : ""}
                    </span>
                    <span className={`min-w-0 break-words ${item.done ? "text-ink-3 line-through" : ""}`}>{item.title}</span>
                  </button>
                </ActionForm>
              </div>
              <ActionForm action={removeItem}>
                <input type="hidden" name="itemId" value={item.id} />
                <button type="submit" aria-label={`ลบ ${item.title}`} className="size-11 rounded-full text-ink-3 hover:bg-subtle">×</button>
              </ActionForm>
            </div>
          ))}
        </div>
        <ActionForm key={items.data.length} action={addItem} className="flex gap-2">
          {idField}
          <input name="title" required maxLength={200} aria-label="งานย่อยใหม่" placeholder="เพิ่มงานย่อย" className={inputClass} />
          <button type="submit" className={`${secondaryButtonClass} shrink-0`}>เพิ่ม</button>
        </ActionForm>
      </section>

      <Attachments taskId={task.id} files={files} />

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
            <Avatar name={person(c.author_id)} color={colors[c.author_id ?? ""]} />
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-ink-2">{person(c.author_id)} · {when(c.created_at)}</p>
              <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
            </div>
          </div>
        ))}
        <ActionForm key={comments.data.length} action={addComment} className="flex gap-2">
          {idField}
          <input name="body" required maxLength={2000} aria-label="คอมเมนต์" placeholder="เขียนคอมเมนต์ พิมพ์ @ชื่อ เพื่อเรียกเพื่อน" className={inputClass} />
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
