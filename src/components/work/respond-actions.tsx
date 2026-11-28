"use client";

import { useState, type ReactNode } from "react";
import { answerPostpone, claimTask, respondTask, reviewTask } from "@/app/work/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActionButton, ZForm, type FieldSpec } from "@/components/zform";
import { patchTask, type ServerAction, type Values } from "@/hooks/use-action";
import type { FormName } from "@/lib/schemas";
import { ACTION, DIALOG, FIELD, MSG } from "@/lib/th";

/** กล่องโต้ตอบ (M9–M11) ที่มีฟอร์ม React Hook Form + Zod หนึ่งชุด */
function FormDialog({
  label,
  title,
  description,
  schema,
  action,
  hidden,
  fields,
  submit,
  success,
  danger,
  size,
}: {
  label: ReactNode;
  title: string;
  description: string;
  schema: FormName;
  action: ServerAction;
  hidden: Values;
  fields: FieldSpec[];
  submit: string;
  success: string;
  danger?: boolean;
  size?: "default" | "sm";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size={size} variant="secondary" className={danger ? "text-destructive" : undefined} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border-line bg-surface">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <ZForm
            schema={schema}
            action={action}
            hidden={hidden}
            fields={fields}
            submit={submit}
            variant={danger ? "destructive" : "default"}
            success={success}
            onDone={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** ผู้รับงาน: รับงาน / ขอเลื่อน / ปฏิเสธ (การ์ดเหลืองและในแผงรายละเอียด) */
export function RespondButtons({ id, today, size = "default" }: { id: string; today: string; size?: "default" | "sm" }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <ActionButton
        action={respondTask}
        values={{ id, action: "accept" }}
        size={size}
        success={MSG.accepted}
        optimistic={(qc) => patchTask(qc, id, { status: "todo" })}
      >
        {ACTION.accept}
      </ActionButton>
      <FormDialog
        label={ACTION.postpone}
        size={size}
        title={DIALOG.postponeTitle}
        description={DIALOG.postponeBody}
        schema="postpone"
        action={respondTask}
        hidden={{ id, action: "postpone" }}
        fields={[
          { name: "date", label: FIELD.newDate, type: "date", min: today, hint: FIELD.fromToday(today) },
          { name: "reason", label: FIELD.reason, type: "textarea", maxLength: 500 },
        ]}
        submit={ACTION.sendRequest}
        success={MSG.postponeSent}
      />
      <FormDialog
        label={ACTION.reject}
        size={size}
        danger
        title={DIALOG.rejectTitle}
        description={DIALOG.rejectBody}
        schema="reject"
        action={respondTask}
        hidden={{ id, action: "reject" }}
        fields={[{ name: "reason", label: FIELD.rejectReason, type: "textarea", maxLength: 500 }]}
        submit={ACTION.reject}
        success={MSG.rejected}
      />
    </div>
  );
}

/** ผู้มอบ: ยอมรับวันใหม่ หรือเสนอวันอื่น */
export function PostponeAnswer({ id }: { id: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <ActionButton action={answerPostpone} values={{ id, accept: "true" }} success={MSG.dateAccepted}>
        {ACTION.acceptDate}
      </ActionButton>
      <FormDialog
        label={ACTION.counterDate}
        title={DIALOG.counterTitle}
        description={DIALOG.counterBody}
        schema="counter"
        action={answerPostpone}
        hidden={{ id, accept: "false" }}
        fields={[{ name: "date", label: FIELD.counterDate, type: "date" }]}
        submit={ACTION.propose}
        success={MSG.countered}
      />
    </div>
  );
}

/** ผู้ตรวจ: อนุมัติ / ขอแก้ (ต้องมีข้อความ) */
export function ReviewButtons({ id }: { id: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <ActionButton action={reviewTask} values={{ id, approve: "true" }} success={MSG.approved} optimistic={(qc) => patchTask(qc, id, { status: "done" })}>
        {ACTION.approve}
      </ActionButton>
      <FormDialog
        label={ACTION.requestChanges}
        title={DIALOG.changesTitle}
        description={DIALOG.changesBody}
        schema="changes"
        action={reviewTask}
        hidden={{ id, approve: "false" }}
        fields={[{ name: "note", label: FIELD.changes, type: "textarea", maxLength: 500 }]}
        submit={ACTION.requestChanges}
        success={MSG.changesSent}
      />
    </div>
  );
}

/** หยิบงานจากกองกลาง: ย้ายเข้างานของฉันทันที ถ้ามีคนหยิบก่อนจะย้อนกลับพร้อมข้อความ "มีคนหยิบไปแล้ว" */
export function ClaimButton({ id, me }: { id: string; me: string }) {
  return (
    <ActionButton
      action={claimTask}
      values={{ id }}
      size="sm"
      success={MSG.claimed}
      optimistic={(qc) => patchTask(qc, id, { status: "todo", owner_id: me })}
    >
      {ACTION.claim}
    </ActionButton>
  );
}
