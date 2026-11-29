"use client";

import { Send } from "lucide-react";
import { setTodoDone } from "@/app/todo/actions";
import { Button } from "@/components/ui/button";
import { useAction, type Values } from "@/hooks/use-action";
import { qk } from "@/lib/queries";
import { ACTION, TODO } from "@/lib/th";
import { showToast } from "@/lib/toast";
import type { Todo, TodoData } from "@/lib/todo";

/** คนทำงานกด "ส่งงาน" เปลี่ยนทันทีพร้อม "เลิกทำ" / ส่งแล้ว คนทำหรือคนสั่งดึงกลับมาแก้ได้ */
export function SubmitWork({ todo, me }: { todo: Todo; me: string }) {
  const mutation = useAction(setTodoDone, {
    // เปลี่ยนบนจอก่อน ถ้าเซิร์ฟเวอร์ไม่สำเร็จ useAction ย้อนกลับให้พร้อมปุ่มลองใหม่
    optimistic: (qc, values: Values) =>
      qc.setQueryData<TodoData>(qk.todos, (d) =>
        d ? { ...d, todos: d.todos.map((t) => (t.id === values.id ? { ...t, done_at: values.done ? new Date().toISOString() : null } : t)) } : d,
      ),
  });
  const set = (done: boolean) => mutation.mutate({ id: todo.id, done });

  const submit = () => {
    set(true);
    showToast({ text: TODO.submitted, action: { label: ACTION.undo, run: () => set(false) } });
  };

  const doer = todo.assignees.includes(me);
  if (todo.done_at) {
    if (!doer && todo.created_by !== me) return null;
    return (
      <Button type="button" variant="outline" className="min-h-11" aria-label={`${TODO.unsubmit}: ${todo.title}`} disabled={mutation.isPending} onClick={() => set(false)}>
        {TODO.unsubmit}
      </Button>
    );
  }
  if (!doer) return null;
  return (
    <Button type="button" className="min-h-11" aria-label={`${TODO.submit}: ${todo.title}`} disabled={mutation.isPending} onClick={submit}>
      <Send aria-hidden="true" className="size-4" />
      {TODO.submit}
    </Button>
  );
}
