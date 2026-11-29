"use client";

import { useState } from "react";
import { reviewTask } from "@/app/work/actions";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui-classes";
import { patchTask, useAction } from "@/hooks/use-action";
import { ACTION, MSG, REVIEW } from "@/lib/th";
import { cn } from "@/lib/utils";

/**
 * แผงตรวจงาน (M11): สิ่งที่ส่งมา + ช่องความคิดเห็น + อนุมัติ / ขอแก้
 * อนุมัติ: ความคิดเห็นไม่บังคับ / ขอแก้: ต้องบอกว่าแก้อะไร งานกลับไป "กำลังทำ"
 */
export function ReviewPanel({ id, round, sentBy, sentAt, checklist, files }: { id: string; round: number; sentBy: string; sentAt: string | null; checklist?: { done: number; total: number }; files: number }) {
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState(false);
  const approve = useAction(reviewTask, { optimistic: (qc) => patchTask(qc, id, { status: "done" }), success: MSG.approved });
  const changes = useAction(reviewTask, { optimistic: (qc) => patchTask(qc, id, { status: "doing" }), success: MSG.changesSent });
  const busy = approve.isPending || changes.isPending;

  const askChanges = () => {
    if (!note.trim()) return setMissing(true);
    changes.mutate({ id, approve: "false", note: note.trim() });
  };
  const doApprove = () => approve.mutate({ id, approve: "true", note: note.trim() });

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl bg-surface p-3 text-[15px]">
        <p className="font-semibold">{REVIEW.submitted(round)}</p>
        <p className="text-ink-2">
          {REVIEW.by(sentBy)}
          {sentAt ? ` · ${sentAt}` : ""}
        </p>
        <p className="text-ink-2">
          {checklist ? REVIEW.checklist(checklist.done, checklist.total) : null}
          {checklist && files ? " · " : null}
          {files ? REVIEW.files(files) : null}
          {!checklist && !files ? REVIEW.seeBelow : null}
        </p>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-ink-2">{REVIEW.comment}</span>
        <textarea
          rows={3}
          maxLength={500}
          value={note}
          placeholder={REVIEW.placeholder}
          aria-invalid={missing && !note.trim()}
          onChange={(e) => setNote(e.target.value)}
          className={cn(inputClass, "py-2")}
        />
        {missing && !note.trim() ? (
          <span role="alert" className="text-sm font-medium text-danger">
            {REVIEW.needNote}
          </span>
        ) : null}
      </label>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" className="min-h-11" disabled={busy} onClick={doApprove}>
          {ACTION.approve}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={askChanges}>
          {ACTION.requestChanges}
        </Button>
      </div>
    </div>
  );
}
