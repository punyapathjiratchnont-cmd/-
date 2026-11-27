"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/app/actions";

export const inputClass =
  "min-h-11 w-full min-w-0 rounded-[12px] border border-line bg-surface px-3 text-[15px] font-normal outline-brand placeholder:text-ink-3";
const base =
  "flex min-h-11 items-center justify-center rounded-[12px] px-4 text-[15px] font-semibold hover:opacity-85 disabled:opacity-50";
export const buttonClass = `${base} bg-brand text-white`;
export const secondaryButtonClass = `${base} bg-subtle text-ink`;
export const dangerButtonClass = `${base} bg-subtle text-danger`;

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
