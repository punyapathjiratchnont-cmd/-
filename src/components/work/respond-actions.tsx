"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { useForm, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import { answerPostpone, claimTask, respondTask, reviewTask } from "@/app/work/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { changesSchema, counterSchema, postponeSchema, rejectSchema } from "@/lib/schemas";
import { ACTION, MSG } from "@/lib/th";

/** ช่องกรอกพร้อมข้อความผิดพลาดจาก Zod */
function Field<T extends FieldValues, O>({ form, name, label, type = "text", multiline }: { form: UseFormReturn<T, unknown, O>; name: Path<T>; label: string; type?: string; multiline?: boolean }) {
  const error = form.formState.errors[name]?.message as string | undefined;
  const id = `f-${name}`;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <Textarea id={id} rows={3} aria-invalid={Boolean(error)} {...form.register(name)} />
      ) : (
        <Input id={id} type={type} aria-invalid={Boolean(error)} {...form.register(name)} />
      )}
      {error ? <p role="alert" className="text-[13px] text-destructive">{error}</p> : null}
    </div>
  );
}

/** กล่องโต้ตอบที่มีฟอร์ม 1 ชุด (M9–M11) */
function FormDialog<S extends z.ZodObject>({
  trigger,
  title,
  description,
  schema,
  submit,
  pending,
  children,
}: {
  trigger: (open: () => void) => ReactNode;
  title: string;
  description: string;
  schema: S;
  submit: { label: string; variant?: "default" | "destructive"; run: (values: z.output<S>, close: () => void) => void };
  pending: boolean;
  children: (form: UseFormReturn<z.input<S>, unknown, z.output<S>>) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const form = useForm<z.input<S>, unknown, z.output<S>>({ resolver: zodResolver(schema) });
  return (
    <>
      {trigger(() => setOpen(true))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border-line bg-surface">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={form.handleSubmit((values) => submit.run(values, () => { setOpen(false); form.reset(); }))}
          >
            {children(form)}
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{ACTION.cancel}</Button>
              <Button type="submit" variant={submit.variant} disabled={pending}>{submit.label}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** ผู้รับงาน: รับงาน / ขอเลื่อน / ปฏิเสธ (การ์ดเหลืองและในแผงรายละเอียด) */
export function RespondButtons({ id, today, size = "default" }: { id: string; today: string; size?: "default" | "sm" }) {
  const [hidden, setHidden] = useState(false);
  const accept = useAction(respondTask, { onOptimistic: () => setHidden(true), onRollback: () => setHidden(false), success: MSG.accepted });
  const postpone = useAction(respondTask, { success: "ส่งคำขอเลื่อนแล้ว รอผู้มอบตอบ" });
  const reject = useAction(respondTask, { success: "ปฏิเสธแล้ว งานกลับเข้ากองกลาง" });
  if (hidden) return <p className="text-sm font-semibold text-done">รับงานแล้ว</p>;

  return (
    <div className="grid grid-cols-3 gap-2">
      <Button size={size} onClick={() => accept.mutate({ id, action: "accept" })} disabled={accept.isPending}>{ACTION.accept}</Button>
      <FormDialog
        trigger={(open) => <Button size={size} variant="secondary" onClick={open}>{ACTION.postpone}</Button>}
        title="ขอเลื่อนวัน"
        description="ผู้มอบจะเห็นวันที่เสนอและเหตุผล งานยังรอตอบรับจนตกลงกัน"
        schema={postponeSchema}
        pending={postpone.isPending}
        submit={{ label: "ส่งคำขอ", run: (v, close) => postpone.mutate({ id, action: "postpone", date: v.date, reason: v.reason }, { onSuccess: close }) }}
      >
        {(form) => (
          <>
            <div className="flex flex-col gap-1.5">
              <Field form={form} name="date" label="วันที่ใหม่" type="date" />
              <span className="text-[12px] text-ink-2">ตั้งแต่วันนี้ ({today}) เป็นต้นไป</span>
            </div>
            <Field form={form} name="reason" label="เหตุผลสั้นๆ" multiline />
          </>
        )}
      </FormDialog>
      <FormDialog
        trigger={(open) => <Button size={size} variant="secondary" className="text-destructive" onClick={open}>{ACTION.reject}</Button>}
        title="ปฏิเสธงานนี้"
        description="งานจะกลับเข้ากองกลาง และผู้มอบจะได้รับแจ้งพร้อมเหตุผล"
        schema={rejectSchema}
        pending={reject.isPending}
        submit={{ label: "ปฏิเสธ", variant: "destructive", run: (v, close) => reject.mutate({ id, action: "reject", reason: v.reason }, { onSuccess: close }) }}
      >
        {(form) => <Field form={form} name="reason" label="เหตุผล" multiline />}
      </FormDialog>
    </div>
  );
}

/** ผู้มอบ: ยอมรับวันใหม่ หรือเสนอวันอื่น */
export function PostponeAnswer({ id }: { id: string }) {
  const accept = useAction(answerPostpone, { success: "ตกลงวันใหม่แล้ว" });
  const counter = useAction(answerPostpone, { success: "เสนอวันอื่นแล้ว" });
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button onClick={() => accept.mutate({ id, accept: "true" })} disabled={accept.isPending}>{ACTION.acceptDate}</Button>
      <FormDialog
        trigger={(open) => <Button variant="secondary" onClick={open}>{ACTION.counterDate}</Button>}
        title="เสนอวันอื่น"
        description="ผู้รับจะได้รับแจ้ง และต้องตอบรับอีกครั้ง"
        schema={counterSchema}
        pending={counter.isPending}
        submit={{ label: "เสนอ", run: (v, close) => counter.mutate({ id, accept: "false", date: v.date }, { onSuccess: close }) }}
      >
        {(form) => <Field form={form} name="date" label="วันที่เสนอ" type="date" />}
      </FormDialog>
    </div>
  );
}

/** ผู้ตรวจ: อนุมัติ / ขอแก้ (ต้องมีข้อความ) */
export function ReviewButtons({ id }: { id: string }) {
  const approve = useAction(reviewTask, { success: "อนุมัติแล้ว งานเสร็จ" });
  const changes = useAction(reviewTask, { success: "ส่งคำขอแก้แล้ว" });
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button onClick={() => approve.mutate({ id, approve: "true" })} disabled={approve.isPending}>{ACTION.approve}</Button>
      <FormDialog
        trigger={(open) => <Button variant="secondary" onClick={open}>{ACTION.requestChanges}</Button>}
        title="ขอแก้งาน"
        description="งานกลับเป็น “กำลังทำ” และผู้รับเห็นข้อความนี้บนสุด"
        schema={changesSchema}
        pending={changes.isPending}
        submit={{ label: "ส่งคำขอแก้", run: (v, close) => changes.mutate({ id, approve: "false", note: v.note }, { onSuccess: close }) }}
      >
        {(form) => <Field form={form} name="note" label="ต้องแก้อะไร" multiline />}
      </FormDialog>
    </div>
  );
}

/** หยิบงานจากกองกลาง: เปลี่ยนทันที ถ้ามีคนหยิบก่อนจะบอก "มีคนหยิบไปแล้ว" */
export function ClaimButton({ id }: { id: string }) {
  const [taken, setTaken] = useState(false);
  const claim = useAction(claimTask, { onOptimistic: () => setTaken(true), onRollback: () => setTaken(false), success: MSG.claimedToast });
  return (
    <Button size="sm" onClick={() => claim.mutate({ id })} disabled={taken}>
      {taken ? ACTION.claimed : ACTION.claim}
    </Button>
  );
}
