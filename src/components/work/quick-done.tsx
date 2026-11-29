"use client";

import { useState } from "react";
import { setStatus } from "@/app/work/actions";
import { patchTask, useAction } from "@/hooks/use-action";
import { ACTION, MSG, STATUS } from "@/lib/th";
import { showToast } from "@/lib/toast";
import type { Status } from "@/lib/work";

/**
 * ติ๊กจบงานจากแถวด้วยแตะเดียว (มีผู้ตรวจ = ส่งตรวจ) เปลี่ยนทันทีแล้วให้ "เลิกทำ" ได้
 * บันทึกไม่สำเร็จ: ย้อนกลับและมีปุ่มลองใหม่ (ใน useAction)
 */
export function QuickDone({ id, status, title, review, repeat }: { id: string; status: Status; title: string; review: boolean; repeat: boolean }) {
  const [checked, setChecked] = useState(false);
  const finishing = status === "doing";
  const target: Status = !finishing ? "doing" : review ? "review" : "done";
  const undo = useAction(setStatus, { optimistic: (qc) => patchTask(qc, id, { status }) });
  const done = useAction(setStatus, {
    optimistic: (qc) => {
      setChecked(true);
      if (!repeat || !finishing) patchTask(qc, id, { status: target });
    },
    onDone: () =>
      showToast({
        text: !finishing ? MSG.started(title) : review ? MSG.sentReview(title) : repeat ? MSG.repeated : MSG.doneTask(title),
        // งานทำซ้ำเลื่อนวันไปแล้ว ย้อนด้วยปุ่มนี้ไม่ได้
        action: repeat && finishing ? undefined : { label: ACTION.undo, run: () => undo.mutate({ id, status }) },
      }),
  });

  return (
    <button
      type="button"
      onClick={() => done.mutate({ id, status: target })}
      disabled={checked && done.isPending}
      aria-label={!finishing ? `${ACTION.start} ${title}` : review ? `${ACTION.sendReview} ${title}` : `${STATUS.done} ${title}`}
      className="flex w-11 shrink-0 items-center justify-center"
    >
      <span
        aria-hidden="true"
        className={`flex size-[22px] items-center justify-center rounded-full border-2 text-xs text-white ${checked ? "border-done bg-done" : "border-line hover:border-done"}`}
      >
        {checked ? "✓" : ""}
      </span>
    </button>
  );
}
