"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Paperclip, Plus } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  addAssignee,
  addComment,
  addItem,
  createTodo,
  deleteComment,
  deleteItem,
  deleteTodo,
  removeAssignee,
  setItemDone,
  updateTodo,
} from "@/app/todo/actions";
import { Avatar } from "@/components/avatar";
import { SubmitWork } from "@/components/todo/submit-work";
import { PendingFileGrid, TodoFileGrid } from "@/components/todo/todo-attachments";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { inputClass } from "@/components/ui-classes";
import { ActionButton } from "@/components/zform";
import { useAction } from "@/hooks/use-action";
import { browserDb } from "@/hooks/use-work";
import { dateKey, formatDayWithYear } from "@/lib/date";
import { fetchTodoComments } from "@/lib/queries";
import { FORMER, TODO } from "@/lib/th";
import { showToast } from "@/lib/toast";
import { PRIORITY_COLORS, type Todo, type TodoFile, type TodoMember } from "@/lib/todo";
import { FILE_MAX, listTodoFiles, removeTodoFiles, uploadTodoFiles } from "@/lib/todo-files";
import { cn } from "@/lib/utils";

const labelClass = "text-[13px] font-semibold text-ink-2";

/** UUID v4 — ไม่ใช้ randomUUID เพราะใช้ไม่ได้เมื่อเปิดผ่าน http ในวง LAN */
function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 border-b border-line pb-3 last:border-b-0">
      {htmlFor ? (
        <label htmlFor={htmlFor} className={labelClass}>
          {label}
        </label>
      ) : (
        <p className={labelClass}>{label}</p>
      )}
      {children}
    </div>
  );
}

/** พิมพ์แล้วกด Enter หรือปุ่มเพิ่ม — ใช้กับงานย่อย ป้ายกำกับ และความคิดเห็น */
function AddLine({
  label,
  maxLength,
  onAdd,
  onDraft,
  disabled,
}: {
  label: string;
  maxLength: number;
  onAdd: (value: string) => void;
  onDraft?: (value: string) => void;
  disabled?: boolean;
}) {
  const [value, setValue] = useState("");
  const add = () => {
    if (!value.trim() || disabled) return;
    onAdd(value.trim());
    setValue("");
    onDraft?.("");
  };
  return (
    <div className="flex items-center gap-2">
      <input
        aria-label={label}
        placeholder={label}
        value={value}
        maxLength={maxLength}
        className={cn(inputClass, "min-h-10 text-sm")}
        onChange={(e) => {
          setValue(e.target.value);
          onDraft?.(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          add();
        }}
      />
      <Button type="button" variant="outline" size="sm" aria-label={label} onClick={add} disabled={disabled || !value.trim()}>
        <Plus aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}

const Chip = ({ text, onRemove }: { text: string; onRemove: () => void }) => (
  <Button type="button" variant="secondary" size="sm" aria-label={`${TODO.removeItem}: ${text}`} onClick={onRemove}>
    {text} ✕
  </Button>
);

function FilePicker({ busy, onPick }: { busy: boolean; onPick: (files: File[]) => void }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-2 self-start rounded-xl border border-dashed border-line px-3 text-sm font-semibold text-ink-2 hover:border-brand hover:text-brand focus-within:border-ring">
      <Paperclip aria-hidden="true" className="size-4" />
      {busy ? TODO.uploading : TODO.attach}
      <input
        type="file"
        multiple
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          onPick(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
    </label>
  );
}

/** ความคิดเห็นและไฟล์ของงานที่มีอยู่แล้ว — โหลดเมื่อเปิดหน้าต่าง */
function Discussion({ todo, me, members }: { todo: Todo; me: string; members: TodoMember[] }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const files = useQuery({ queryKey: ["todoFiles", todo.id], queryFn: () => listTodoFiles(browserDb(), todo.id) });
  const comments = useQuery({ queryKey: ["todoComments", todo.id], queryFn: () => fetchTodoComments(browserDb(), todo.id) });
  const comment = useAction(addComment);
  const nameOf = new Map(members.map((m) => [m.id, m.name]));
  const refresh = () => qc.invalidateQueries({ queryKey: ["todoFiles", todo.id] });

  const upload = async (list: File[]) => {
    if (!list.length) return;
    setBusy(true);
    const failed = await uploadTodoFiles(browserDb(), todo.id, list);
    setBusy(false);
    if (failed.length) showToast({ text: TODO.uploadFailed(failed.join(", ")), tone: "error" });
    refresh();
  };
  const remove = async (f: TodoFile) => {
    if (!window.confirm(TODO.confirmFile(f.name))) return;
    if (await removeTodoFiles(browserDb(), [f.path])) showToast({ text: TODO.removeFailed, tone: "error" });
    refresh();
  };

  return (
    <>
      <section className="flex flex-col gap-2 border-t border-line pt-3">
        <p className={labelClass}>{TODO.files}</p>
        {files.isLoading ? <p className="text-xs text-ink-3">กำลังโหลดไฟล์แนบ…</p> : null}
        {files.isError ? <p role="alert" className="text-xs font-medium text-danger">โหลดไฟล์แนบไม่สำเร็จ</p> : null}
        {files.data?.length ? <TodoFileGrid files={files.data} onRemove={remove} /> : null}
        <FilePicker busy={busy} onPick={upload} />
      </section>

      <section className="flex flex-col gap-2 border-t border-line pt-3">
        <p className={labelClass}>{TODO.comments}</p>
        {comments.isLoading ? <p className="text-xs text-ink-3">กำลังโหลดความคิดเห็น…</p> : null}
        {comments.isError ? <p role="alert" className="text-xs font-medium text-danger">โหลดความคิดเห็นไม่สำเร็จ</p> : null}
        {comments.data?.map((c) => (
          <div key={c.id} className="rounded-xl bg-subtle px-3 py-2">
            <div className="flex items-center gap-2 text-xs text-ink-2">
              <Avatar member={members.find((m) => m.id === c.created_by)} className="size-6" />
              <span className="font-semibold">{nameOf.get(c.created_by ?? "") ?? FORMER}</span>
              <span>{formatDayWithYear(dateKey(new Date(c.created_at)))}</span>
              {c.created_by === me ? (
                <ActionButton action={deleteComment} values={{ id: c.id }} variant="ghost" size="sm" className="ml-auto h-6 px-2" label={TODO.removeComment} confirm={TODO.removeComment}>
                  ✕
                </ActionButton>
              ) : null}
            </div>
            <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
          </div>
        ))}
        <AddLine label={TODO.addComment} maxLength={2000} disabled={comment.isPending} onAdd={(body) => comment.mutate({ id: todo.id, body })} />
      </section>
    </>
  );
}

/**
 * หน้าต่างงานสองฝั่ง: ซ้าย = เนื้อหา งานย่อย ไฟล์ ความคิดเห็น / ขวา = โปรเจกต์ วันที่ ความสำคัญ ป้าย คนทำงาน
 * ไม่ส่ง todo = เพิ่มงานใหม่ (บันทึกทั้งหมดครั้งเดียว) ส่ง todo = งานย่อย คน ไฟล์ และความคิดเห็นบันทึกทันที
 */
export function TodoSheet({
  teamId,
  me,
  todo,
  tags,
  members,
  defaultTag,
  onClose,
}: {
  teamId: string;
  me: string;
  todo?: Todo;
  tags: string[];
  members: TodoMember[];
  defaultTag?: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [id] = useState(() => todo?.id ?? newId());
  const [form, setForm] = useState(() => ({
    title: todo?.title ?? "",
    details: todo?.details ?? "",
    tag: todo ? (todo.tag ?? "") : (defaultTag ?? ""),
    due: todo?.due_date ?? "",
    deadline: todo?.deadline ?? "",
    priority: String(todo?.priority ?? 4),
    labels: todo?.labels ?? [],
  }));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(false);
  // ใช้เฉพาะตอนเพิ่มงานใหม่
  const [assignees, setAssignees] = useState<string[]>([]);
  const [items, setItems] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const itemDraft = useRef("");
  const labelDraft = useRef("");

  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
  };

  const create = useAction(createTodo, {
    success: TODO.added,
    onDone: async () => {
      if (files.length) {
        setUploading(true);
        const failed = await uploadTodoFiles(browserDb(), id, files);
        if (failed.length) showToast({ text: TODO.uploadFailed(failed.join(", ")), tone: "error" });
        qc.invalidateQueries();
      }
      onClose();
    },
  });
  const update = useAction(updateTodo, { onDone: () => setDirty(false), success: TODO.saved });
  const subtask = useAction(addItem);
  const assign = useAction(addAssignee);
  const unassign = useAction(removeAssignee);
  const remove = useAction(deleteTodo, { onDone: onClose });

  const people = todo ? todo.assignees : assignees;
  const togglePerson = (userId: string) => {
    const on = people.includes(userId);
    if (todo) (on ? unassign : assign).mutate({ id, userId });
    else setAssignees((list) => (on ? list.filter((x) => x !== userId) : [...list, userId]));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return setError(true);
    const extra = labelDraft.current.trim();
    const labels = extra && !form.labels.includes(extra) ? [...form.labels, extra].slice(0, 10) : form.labels;
    const fields = { ...form, labels: JSON.stringify(labels) };
    if (todo) update.mutate({ ...fields, id });
    else create.mutate({ ...fields, id, teamId, assignees: JSON.stringify(assignees), items: JSON.stringify([...items, itemDraft.current.trim()].filter(Boolean).slice(0, 50)) });
  };

  const removeAll = async () => {
    if (!todo || deleting || !window.confirm(TODO.confirmTodo(todo.title))) return;
    setDeleting(true);
    try {
      // ลบไฟล์ก่อน เพราะหลังลบงานแล้วจะไม่มีสิทธิ์แตะไฟล์
      const db = browserDb();
      const list = await listTodoFiles(db, id);
      if (await removeTodoFiles(db, list.map((f) => f.path))) {
        showToast({ text: TODO.removeFailed, tone: "error" });
        setDeleting(false);
        return;
      }
      remove.mutate({ id });
    } catch {
      showToast({ text: TODO.removeFailed, tone: "error" });
      setDeleting(false);
    }
  };

  const hasUnsaved = dirty || (!todo && (Boolean(form.title.trim()) || items.length > 0 || files.length > 0));
  const tryClose = () => {
    if (uploading || deleting) return;
    if (hasUnsaved && !window.confirm("ยังไม่ได้บันทึกการแก้ไข ต้องการปิดหน้าต่างนี้หรือไม่?")) return;
    onClose();
  };

  const missingTitle = error && !form.title.trim();
  const busy = create.isPending || update.isPending || uploading || deleting;

  return (
    <Dialog open onOpenChange={(open) => !open && tryClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto text-ink sm:max-w-4xl">
        <DialogHeader className="text-left">
          <DialogTitle>{todo ? TODO.detailTitle : TODO.create}</DialogTitle>
          <DialogDescription>{TODO.subtitle}</DialogDescription>
        </DialogHeader>

        {/* ไม่ใช้ <form> ครอบทั้งหน้า เพราะปุ่มและช่องเพิ่มรายการข้างในต้องไม่ส่งฟอร์ม */}
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-start gap-2.5">
              <input
                aria-label={TODO.title}
                autoFocus={!todo}
                className={cn(inputClass, "text-lg font-bold")}
                value={form.title}
                maxLength={200}
                placeholder={TODO.title}
                aria-invalid={missingTitle}
                onChange={(e) => set({ title: e.target.value })}
              />
            </div>
            {missingTitle ? (
              <p role="alert" className="text-[13px] font-medium text-danger">
                {TODO.needTitle}
              </p>
            ) : null}
            <textarea aria-label={TODO.details} className={cn(inputClass, "py-2")} rows={4} maxLength={2000} value={form.details} placeholder={TODO.details} onChange={(e) => set({ details: e.target.value })} />

            <section className="flex flex-col gap-2 border-t border-line pt-3">
              <p className={labelClass}>{TODO.items}</p>
              <ul className="flex flex-col">
                {todo
                  ? todo.items.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 border-b border-line py-1.5">
                      <ActionButton
                        action={setItemDone}
                        values={{ id: i.id, done: !i.done_at }}
                        variant="outline"
                        size="sm"
                        pressed={Boolean(i.done_at)}
                        label={`${TODO.markDone}: ${i.title}`}
                        className={cn("size-5 min-h-0 shrink-0 rounded-full border-2 p-0 text-[11px]", i.done_at && "border-done bg-done-soft text-done")}
                      >
                        {i.done_at ? "✓" : ""}
                      </ActionButton>
                      <span className={cn("min-w-0 flex-1 break-words text-sm", i.done_at && "text-ink-3 line-through")}>{i.title}</span>
                      <ActionButton action={deleteItem} values={{ id: i.id }} variant="ghost" size="sm" label={`${TODO.removeItem}: ${i.title}`} confirm={TODO.confirmItem(i.title)}>
                        ✕
                      </ActionButton>
                    </li>
                  ))
                  : items.map((text, index) => (
                    <li key={`${index}-${text}`} className="flex items-center gap-3 border-b border-line py-1">
                      <span aria-hidden="true" className="size-5 shrink-0 rounded-full border-2 border-ink-3" />
                      <span className="min-w-0 flex-1 break-words text-sm">{text}</span>
                      <Button type="button" variant="ghost" size="sm" aria-label={`${TODO.removeItem}: ${text}`} onClick={() => setItems((list) => list.filter((_, i) => i !== index))}>
                        ✕
                      </Button>
                    </li>
                  ))}
              </ul>
              <AddLine
                label={TODO.addItem}
                maxLength={200}
                onDraft={todo ? undefined : (v) => (itemDraft.current = v)}
                disabled={subtask.isPending || (!todo && items.length >= 50)}
                onAdd={(title) => (todo ? subtask.mutate({ id, title }) : setItems((list) => [...list, title]))}
              />
            </section>

            {todo ? (
              <Discussion todo={todo} me={me} members={members} />
            ) : (
              <section className="flex flex-col gap-2 border-t border-line pt-3">
                <p className={labelClass}>{TODO.files}</p>
                <PendingFileGrid files={files} onRemove={(index) => setFiles((list) => list.filter((_, i) => i !== index))} />
                <FilePicker
                  busy={uploading}
                  onPick={(picked) => {
                    const big = picked.filter((f) => f.size > FILE_MAX);
                    if (big.length) showToast({ text: TODO.tooBig(big.map((f) => f.name).join(", ")), tone: "error" });
                    setFiles((list) => [...list, ...picked.filter((f) => f.size <= FILE_MAX)]);
                  }}
                />
              </section>
            )}
          </div>

          <aside className="flex min-w-0 flex-col gap-3 self-start rounded-2xl bg-subtle p-3">
            <Field label={TODO.project} htmlFor="todo-tag">
              <input id="todo-tag" list="todo-tags" className={inputClass} value={form.tag} maxLength={40} placeholder={TODO.tagExample} onChange={(e) => set({ tag: e.target.value })} />
              <datalist id="todo-tags">
                {tags.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              {tags.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <Button key={t} type="button" size="sm" variant={form.tag === t ? "default" : "outline"} aria-pressed={form.tag === t} onClick={() => set({ tag: form.tag === t ? "" : t })}>
                      {t}
                    </Button>
                  ))}
                </div>
              ) : null}
            </Field>
            <Field label={TODO.due} htmlFor="todo-due">
              <input id="todo-due" type="date" className={inputClass} value={form.due} onChange={(e) => set({ due: e.target.value })} />
            </Field>
            <Field label={TODO.deadline} htmlFor="todo-deadline">
              <input id="todo-deadline" type="date" className={inputClass} value={form.deadline} onChange={(e) => set({ deadline: e.target.value })} />
            </Field>
            <Field label={TODO.priority} htmlFor="todo-priority">
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: PRIORITY_COLORS[Number(form.priority)] }} />
                <select id="todo-priority" className={inputClass} value={form.priority} onChange={(e) => set({ priority: e.target.value })}>
                  {([1, 2, 3, 4] as const).map((p) => (
                    <option key={p} value={p}>
                      {TODO.priorities[p]}
                    </option>
                  ))}
                </select>
              </div>
            </Field>
            <Field label={TODO.labels}>
              {form.labels.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {form.labels.map((l) => (
                    <Chip key={l} text={l} onRemove={() => set({ labels: form.labels.filter((x) => x !== l) })} />
                  ))}
                </div>
              ) : null}
              <AddLine
                label={TODO.addLabel}
                maxLength={30}
                disabled={form.labels.length >= 10}
                onDraft={(v) => {
                  labelDraft.current = v;
                  if (v) setDirty(true);
                }} onAdd={(l) => !form.labels.includes(l) && set({ labels: [...form.labels, l] })} />
            </Field>
            <Field label={TODO.people}>
              {todo?.created_by ? <p className="text-xs text-ink-2">{TODO.createdBy(members.find((m) => m.id === todo.created_by)?.name ?? FORMER)}</p> : null}
              <div className="flex flex-wrap gap-2">
                {members.map((m) => {
                  const on = people.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={on}
                      disabled={assign.isPending || unassign.isPending}
                      onClick={() => togglePerson(m.id)}
                      className={cn(
                        "flex w-[4.5rem] cursor-pointer flex-col items-center gap-1 rounded-xl p-1.5 transition-colors hover:bg-surface disabled:opacity-50",
                        on && "bg-surface ring-2 ring-brand",
                      )}
                    >
                      <span className="relative">
                        <Avatar member={m} className={cn("size-11 text-base", !on && "opacity-60")} />
                        {on ? (
                          <span aria-hidden="true" className="absolute -right-1 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-on-brand">
                            ✓
                          </span>
                        ) : null}
                      </span>
                      <span className="w-full truncate text-center text-[11px] font-semibold">{m.name}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-ink-2">{TODO.peopleHint}</p>
            </Field>
          </aside>
        </div>

        <form onSubmit={submit} className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          {todo ? (
            <Button type="button" variant="ghost" className="text-danger" onClick={removeAll} disabled={remove.isPending || deleting}>
              {deleting || remove.isPending ? "กำลังลบ…" : TODO.remove}
            </Button>
          ) : null}
          {todo ? <SubmitWork todo={todo} me={me} /> : null}
          <Button type="button" variant="outline" className="ml-auto" onClick={tryClose} disabled={uploading || deleting}>
            {TODO.close}
          </Button>
          <Button type="submit" disabled={busy || (Boolean(todo) && !dirty)}>
            {uploading ? TODO.uploading : todo ? TODO.save : TODO.create}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
