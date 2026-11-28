"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/app/actions";


export function FormMessage({ state }: { state: FormState }) {
  if (state.error) return <p role="alert" className="text-[13px] font-medium text-danger">{state.error}</p>;
  if (state.message) return <p role="status" className="text-[13px] text-ink-2">{state.message}</p>;
  return null;
}

/** ฟอร์มที่เรียก Server Action แล้วแสดงข้อความผิดพลาด — confirm = ถามยืนยันก่อนส่ง */
export function ActionForm({
  action,
  children,
  className,
  confirm,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className="flex flex-col gap-2"
    >
      <fieldset disabled={pending} className={className}>
        {children}
      </fieldset>
      <FormMessage state={state} />
    </form>
  );
}
